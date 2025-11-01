const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { isLoggedIn, isAdmin } = require('../middleware/authMiddleware');

// All routes in this file are protected by isLoggedIn and isAdmin
router.use(isLoggedIn, isAdmin);

// --- WORK ORDER MANAGEMENT --- [cite: 3]

// GET /admin/work-orders
router.get('/work-orders', async (req, res) => {
    try {
        const [workOrders] = await db.execute(`
            SELECT *, DATE_FORMAT(start_date, '%Y-%m-%d') as start_date, DATE_FORMAT(end_date, '%Y-%m-%d') as end_date
            FROM work_orders ORDER BY sap_order_number 
        `);
        res.render('work_orders', { title: 'Work Order Management', workOrders });
    } catch (err) {
        console.error(err);
        req.flash('error', 'Failed to load work orders.');
        res.redirect('/dashboard');
    }
});

// POST /admin/work-orders/add 
router.post('/work-orders/add', async (req, res) => {
    const {
        sap_order_number, sap_order_date, work_order_description, work_order_number,
        work_order_date, start_date, end_date, vendor_name, vendor_code, location_type,
        allot_g1, allot_g2, allot_g3, allot_g4, allot_g5,allot_g6
    } = req.body; 

    const allotments = [allot_g1, allot_g2, allot_g3, allot_g4, allot_g5, allot_g6];
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        // 1. Insert into work_orders
        const [woResult] = await conn.execute(
            `INSERT INTO work_orders (sap_order_number, sap_order_date, work_order_description, work_order_number, work_order_date, start_date, end_date, vendor_name, vendor_code, location_type)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [sap_order_number, sap_order_date, work_order_description, work_order_number, work_order_date, start_date, end_date, vendor_name, vendor_code, location_type]
        ); 

        const newWorkOrderId = woResult.insertId;

        // 2. Insert allotments [cite: 7]
        for (let i = 0; i < allotments.length; i++) {
            if (allotments[i] > 0) {
                await conn.execute(
                    `INSERT INTO work_order_allotments (work_order_id, group_id, allotted_quantity)
                     VALUES (?, ?, ?)`,
                    [newWorkOrderId, i + 1, allotments[i]] // Group IDs are 1-5
                );
            }
        }

        await conn.commit();
        req.flash('success', `Work Order ${sap_order_number} added successfully.`);
    } catch (err) {
        await conn.rollback();
        console.error(err);
        if (err.code === 'ER_DUP_ENTRY') {
            req.flash('error', `SAP Order Number ${sap_order_number} already exists.`);
        } else {
            req.flash('error', 'Failed to add work order.');
        }
    } finally {
        conn.release();
    }
    res.redirect('/admin/work-orders');
});

// POST /admin/work-orders/amend 
router.post('/work-orders/amend', async (req, res) => {
    const {
        sap_order_number, // End_date is removed
        amend_allot_g1, amend_allot_g2, amend_allot_g3, amend_allot_g4, amend_allot_g5,amend_allot_g6
    } = req.body;
    
    const allotments = [amend_allot_g1, amend_allot_g2, amend_allot_g3, amend_allot_g4, amend_allot_g5,amend_allot_g6];
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        // 1. Get Work Order ID
        const [woRows] = await conn.execute('SELECT id FROM work_orders WHERE sap_order_number = ?', [sap_order_number]);
        if (woRows.length === 0) {
            throw new Error('Work Order not found.');
        }
        const workOrderId = woRows[0].id;

        // 2. Update end date logic is REMOVED
        
        // 3. Update/Insert allotments
        // (This loop logic remains the same)
        for (let i = 0; i < allotments.length; i++) {
            const groupId = i + 1;
            const quantity = allotments[i];
            if (quantity !== null && quantity !== undefined && quantity !== '') { // Added check for empty string
                await conn.execute(
                    `INSERT INTO work_order_allotments (work_order_id, group_id, allotted_quantity)
                     VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE allotted_quantity = ?`,
                    [workOrderId, groupId, quantity, quantity]
                );
            }
        }

        await conn.commit();
        req.flash('success', `Work Order ${sap_order_number} quantities amended successfully.`);
    } catch (err) {
        await conn.rollback();
        console.error(err);
        req.flash('error', `Failed to amend quantities: ${err.message}`);
    } finally {
        conn.release();
    }
    res.redirect('/admin/work-orders');
});


router.post('/work-orders/amend-date', async (req, res) => {
    const { sap_order_number, end_date } = req.body;

    // Validation
    if (!sap_order_number || !end_date) {
        req.flash('error', 'SAP Order Number and New End Date are required.');
        return res.redirect('/admin/work-orders');
    }

    try {
        const [result] = await db.execute(
            'UPDATE work_orders SET end_date = ? WHERE sap_order_number = ?',
            [end_date, sap_order_number]
        );

        if (result.affectedRows === 0) {
            throw new Error('Work Order not found or no change made.');
        }

        req.flash('success', `Work Order ${sap_order_number} end date updated successfully.`);
    } catch (err) {
        console.error(err);
        req.flash('error', `Failed to amend end date: ${err.message}`);
    }
    res.redirect('/admin/work-orders');
});

router.get('/materials', async (req, res) => {
    try {
        const [groups] = await db.execute('SELECT * FROM material_groups');
        const [subGroups] = await db.execute('SELECT * FROM material_sub_groups ORDER BY group_id, sub_group_name');
        const [materials] = await db.execute(`
            SELECT m.*, g.group_name, sg.sub_group_name 
            FROM materials m
            JOIN material_groups g ON m.group_id = g.id
            LEFT JOIN material_sub_groups sg ON m.sub_group_id = sg.id
            ORDER BY g.id, m.description
        `);
        res.render('materials.ejs', {
            title: 'FIM Material Master',
            groups,
            subGroups,
            materials
        });
    } catch (err) {
        console.error(err);
        req.flash('error', 'Failed to load material master.');
        res.redirect('/dashboard');
    }
});

// POST /admin/materials/add
router.post('/materials/add', async (req, res) => {
    const { material_code, description, unit, group_id, sub_group_id } = req.body;
    try {
        await db.execute(
            `INSERT INTO materials (material_code, description, unit, group_id, sub_group_id)
             VALUES (?, ?, ?, ?, ?)`,
            [material_code, description, unit, group_id, sub_group_id || null]
        ); 
        req.flash('success', 'Material added successfully.');
    } catch (err) {
        console.error(err);
        if (err.code === 'ER_DUP_ENTRY') {
            req.flash('error', 'Material code already exists.');
        } else {
            req.flash('error', 'Failed to add material.');
        }
    }
    res.redirect('/admin/materials');
});

module.exports = router;