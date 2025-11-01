const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { isLoggedIn } = require('../middleware/authMiddleware');

// All routes from here require login
router.use(isLoggedIn);

// GET /dashboard
router.get('/dashboard', (req, res) => {
    res.render('dashboard', { title: 'Dashboard' });
});

// GET /transactions [cite: 21]
router.get('/transactions', async (req, res) => {
    try {
        // Fetch all materials for the dropdown
        const [materials] = await db.execute(`
            SELECT m.id, m.description, m.unit, g.group_name 
            FROM materials m
            JOIN material_groups g ON m.group_id = g.id
            ORDER BY g.group_name, m.description
        `);
        res.render('transactions', { title: 'FIM Transactions', materials });
    } catch (err) {
        console.error(err);
        req.flash('error', 'Failed to load transaction page.');
        res.redirect('/dashboard');
    }
});

router.post('/transactions/add', async (req, res) => {
    // --- THIS IS THE FIX ---
    // We now get sap_order_number from req.body, not work_order_id
    const {
        sap_order_number, 
        material_id,
        movement_type,
        quantity,
        control_number,
        control_date
    } = req.body;

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        // --- 1. Get all required data for validation ---
        // We now find the work order by its SAP NUMBER
        const [woRows] = await conn.execute(
            'SELECT * FROM work_orders WHERE sap_order_number = ?',
            [sap_order_number]
        );
        // --- END FIX ---
        
        if (woRows.length === 0) {
            throw new Error('Validation Error: Work Order not found.');
        }
        const workOrder = woRows[0];
        const work_order_id = workOrder.id; // Get the ID for later
        
        const [matRows] = await conn.execute(
            'SELECT * FROM materials WHERE id = ?',
            [material_id]
        );
        const material = matRows[0];
        const materialGroupId = material.group_id;

        // --- 2. VALIDATION CHECKS ---

        if (movement_type === 'Issue') {
            // Check 1: Work Order Expiry (This line will no longer crash)
            const ctrlDate = new Date(control_date);
            const startDate = new Date(workOrder.start_date);
            const endDate = new Date(workOrder.end_date);

        // Normalize dates to compare them without time
            ctrlDate.setHours(0, 0, 0, 0);
            startDate.setHours(0, 0, 0, 0);
            endDate.setHours(0, 0, 0, 0);
            if (ctrlDate < startDate) {
                throw new Error("Validation Error: Cannot issue material. Work order period hasn't started yet");
            }
            if (ctrlDate > endDate) {
                throw new Error('Validation Error: Cannot issue material. Work order period has expired.');
            }

            // Check 2: Allotted Quantity
            const [groupSum] = await conn.execute(
                `SELECT 
                    SUM(CASE WHEN t.movement_type = 'Issue' THEN t.quantity ELSE -t.quantity END) as net_issued
                 FROM transactions t
                 JOIN materials m ON t.material_id = m.id
                 WHERE t.work_order_id = ? AND m.group_id = ?`,
                [work_order_id, materialGroupId]
            );
            const netIssued = parseFloat(groupSum[0].net_issued || 0);

            const [allotRows] = await conn.execute(
                'SELECT allotted_quantity FROM work_order_allotments WHERE work_order_id = ? AND group_id = ?',
                [work_order_id, materialGroupId]
            );
            if (!allotRows[0]){
               throw new Error('Validation Error: cannot issue material .please check material availability and allotment status');
                }
            const allottedQty = parseFloat(allotRows[0].allotted_quantity || 0);

            if ((netIssued + parseFloat(quantity)) > allottedQty) {
                throw new Error(`Validation Error: Issue exceeds allotted quantity for this group. (Allotted: ${allottedQty}, Net Issued: ${netIssued}, Pending: ${allottedQty - netIssued})`);
            }
        } else if (movement_type === 'Return') {
            // Check 3: Return Quantity
            const [matSum] = await conn.execute(
                `SELECT 
                    SUM(CASE WHEN movement_type = 'Issue' THEN quantity ELSE -quantity END) as net_issued
                 FROM transactions
                 WHERE work_order_id = ? AND material_id = ?`,
                [work_order_id, material_id]
            );
            const netIssuedForMaterial = parseFloat(matSum[0].net_issued || 0);

            if (parseFloat(quantity) > netIssuedForMaterial) {
                throw new Error(`Validation Error: Return quantity (${quantity}) cannot be more than the total net quantity issued for this material (${netIssuedForMaterial}).`);
            }
        }

        // --- 3. Determine Movement Type Code ---
        let movement_type_code = '';
        const sap = workOrder.sap_order_number;
        const loc = workOrder.location_type; 

        if (sap.startsWith('51000')) {
            movement_type_code = (movement_type === 'Issue') ? 'Z17' : 'Z18';
        } else if (sap.startsWith('52000') || sap.startsWith('53000') || sap.startsWith('54000')) {
            if (movement_type === 'Issue') {
                movement_type_code = (loc === 'Plant') ? 'Z19' : 'Z13';
            } else { // Return
                movement_type_code = (loc === 'Plant') ? 'Z20' : 'Z14';
            }
        }

        // --- 4. Insert Transaction ---
        const [result] = await conn.execute(
            `INSERT INTO transactions (work_order_id, material_id, movement_type, movement_type_code, quantity, control_number, control_date)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [work_order_id, material_id, movement_type, movement_type_code, quantity, control_number, control_date]
        );

        await conn.commit();
        
        res.json({ 
            success: true, 
            serialNumber: result.insertId 
        });

    } catch (err) {
        await conn.rollback();
        console.error(err);
        if (err.message.startsWith('Validation Error:')) {
            return res.status(400).json({ success: false, error: err.message });
        }
        res.status(500).json({ success: false, error: 'Failed to record transaction. A server error occurred.' });
    } finally {
        conn.release();
    }
});

// GET /reports [cite: 33]
router.get('/reports', (req, res) => {
    res.render('reports', { 
        title: 'Generate Reports',
        reportData: null // Initialize as null
    });
});

// POST /reports/generate
router.post('/reports/generate', async (req, res) => {
    const { sap_order_number } = req.body;
    let reportData = null;

    try {
        // 1. Fetch Order Details [cite: 34]
        const [woRows] = await db.execute(
            `SELECT *, 
                DATE_FORMAT(sap_order_date, '%d-%b-%Y') as formatted_sap_order_date,
                DATE_FORMAT(work_order_date, '%d-%b-%Y') as formatted_wo_date,
                DATE_FORMAT(start_date, '%d-%b-%Y') as formatted_start,
                DATE_FORMAT(end_date, '%d-%b-%Y') as formatted_end
             FROM work_orders WHERE sap_order_number = ?`,
            [sap_order_number]
        );

        if (woRows.length > 0) {
            const orderDetails = woRows[0];

            // 2. Fetch Allotment Summary
            const [allotment] = await db.execute(
                `SELECT g.group_name, wa.allotted_quantity
                 FROM work_order_allotments wa
                 JOIN material_groups g ON wa.group_id = g.id
                 WHERE wa.work_order_id = ?
                 ORDER BY g.id`,
                [orderDetails.id]
            );

            // 3. Fetch Transactions Chronologically [cite: 33]
            const [transactions] = await db.execute(
                `SELECT 
                    t.id, 
                    DATE_FORMAT(t.control_date, '%d-%b-%Y') as trans_date,
                    t.control_number,
                    m.material_code,
                    m.description,
                    m.unit,
                    t.movement_type,
                    t.movement_type_code,
                    t.quantity
                 FROM transactions t
                 JOIN materials m ON t.material_id = m.id
                 WHERE t.work_order_id = ?
                 ORDER BY t.control_date ASC, t.id ASC`,
                [orderDetails.id]
            );

            reportData = { orderDetails, allotment, transactions };
        } else {
            req.flash('error', `No work order found with SAP number: ${sap_order_number}`);
        }
    } catch (err) {
        console.error(err);
        req.flash('error', 'Failed to generate report.');
    }

    // Re-render the same page with the report data
    res.render('reports', {
        title: 'Generate Reports',
        reportData: reportData
    });
});


// --- API ENDPOINTS (for client-side JS) ---

// GET /api/work-order/:sap
// Fetches all details for the transaction page [cite: 22, 23, 24, 25]
router.get('/api/work-order/:sap', async (req, res) => {
    const { sap } = req.params;
    try {
        // 1. Get Work Order
        const [woRows] = await db.execute('SELECT *, DATE_FORMAT(sap_order_date, "%d-%b-%Y") as formatted_sap_order_date,DATE_FORMAT(start_date, "%d-%b-%Y") as formatted_start_date,DATE_FORMAT(end_date, "%d-%b-%Y") as formatted_end_date FROM work_orders WHERE sap_order_number = ?', [sap]);
        if (woRows.length === 0) {
            return res.status(404).json({ error: 'Work Order not found.' });
        }
        const workOrder = woRows[0];

        // 2. Get Recent 10 Transactions [cite: 24]
        const [recentTransactions] = await db.execute(
            `SELECT 
                t.id, 
                DATE_FORMAT(t.control_date, '%d-%b-%Y') as date, 
                m.description, 
                t.movement_type, 
                t.quantity, 
                m.unit
             FROM transactions t
             JOIN materials m ON t.material_id = m.id
             WHERE t.work_order_id = ?
             ORDER BY t.transaction_timestamp DESC
             LIMIT 10`,
            [workOrder.id]
        );

        // 3. Get Allotment vs. Issued Summary [cite: 25]
        const [summary] = await db.execute(
            `SELECT 
                g.group_name,
                wa.allotted_quantity,
                COALESCE(SUM(CASE WHEN t.movement_type = 'Issue' THEN t.quantity ELSE 0 END), 0) AS total_issued,
                COALESCE(SUM(CASE WHEN t.movement_type = 'Return' THEN t.quantity ELSE 0 END), 0) AS total_returned,
                (wa.allotted_quantity - (COALESCE(SUM(CASE WHEN t.movement_type = 'Issue' THEN t.quantity ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN t.movement_type = 'Return' THEN t.quantity ELSE 0 END), 0))) AS balance_quantity
            FROM work_order_allotments wa
            JOIN material_groups g ON wa.group_id = g.id
            LEFT JOIN materials m ON m.group_id = g.id
            LEFT JOIN transactions t ON t.material_id = m.id AND t.work_order_id = wa.work_order_id
            WHERE wa.work_order_id = ?
            GROUP BY g.group_name, wa.allotted_quantity
            ORDER BY g.id`,
            [workOrder.id]
        );

        res.json({
            workOrder, // [cite: 23]
            recentTransactions, // [cite: 24]
            summary // [cite: 25]
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});


module.exports = router;