document.addEventListener('DOMContentLoaded', () => {

    // --- Transaction Page ---
    const searchBtn = document.getElementById('searchOrderBtn');
    const sapSearchInput = document.getElementById('sap_search');
    const transactionWrapper = document.getElementById('transaction-wrapper');
    const searchError = document.getElementById('search-error');
    const searchSpinner = document.getElementById('search-spinner');
    const transactionForm = document.getElementById('transactionForm');
    const txError = document.getElementById('tx-error');
    const txSpinner = document.getElementById('tx-spinner');
    const submitTransactionBtn = document.getElementById('submitTransactionBtn');

    // === FEATURE 1: TOM-SELECT (Searchable Dropdown) ===
    const materialSelect = new TomSelect("#material_id",{
        sortField: {
            field: "text",
            direction: "asc"
        },
        placeholder: "Search for a material..."
    });

    // === FEATURE 2: AUTO-SAP-CODE ===
    let currentWorkOrder = null; // Stores the currently loaded work order
    const movementTypeSelect = document.getElementById('movement_type');
    const autoCodeInput = document.getElementById('auto_movement_code');

    // === FEATURE 3: TRANSACTION PREVIEW MODAL ===
    const confirmModalElement = document.getElementById('confirmTransactionModal');
    const proceedTransactionBtn = document.getElementById('proceedTransactionBtn');
    let transactionModal; // To hold the modal instance
    if (confirmModalElement) {
        transactionModal = new bootstrap.Modal(confirmModalElement);
    }
    // === END NEW FEATURES ===


    // --- Function to fetch and populate all WO data ---
    const fetchWorkOrderData = async () => {
        // (This function remains unchanged from the previous version)
        const sapNumber = sapSearchInput.value;
        if (!sapNumber || sapNumber.length < 10) {
            searchError.textContent = 'Please enter a valid 10-digit SAP number.';
            return;
        }

        searchError.textContent = '';
        searchSpinner.style.display = 'block';
        transactionWrapper.style.display = 'none';

        materialSelect.clear(); 
        if (autoCodeInput) autoCodeInput.value = ''; 

        try {
            const response = await fetch(`/api/work-order/${sapNumber}`);
            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Work Order not found.');
            }
            const data = await response.json();
            
            currentWorkOrder = data.workOrder; 
            
            document.getElementById('wo_description').textContent = data.workOrder.work_order_description;
            document.getElementById('wo_sap_number').textContent = `${data.workOrder.sap_order_number} (dated ${data.workOrder.formatted_sap_order_date})`;
            document.getElementById('wo_vendor').textContent = data.workOrder.vendor_name;
            document.getElementById('wo_vendor_code').textContent = data.workOrder.vendor_code;
            document.getElementById('wo_period').textContent = `${data.workOrder.formatted_start_date} to ${data.workOrder.formatted_end_date}`;
            document.getElementById('wo_location').textContent = data.workOrder.location_type;
            document.getElementById('wo_work_order').textContent = data.workOrder.work_order_number;

            // 2. Populate Summary Table (and Allotment Details)
            const summaryBody = document.getElementById('summary-table-body');
            summaryBody.innerHTML = ''; // Clear old data
            
            data.summary.forEach(group => {
                const allottedQty = parseFloat(group.allotted_quantity).toFixed(3);
                const netIssued = (parseFloat(group.total_issued) - parseFloat(group.total_returned)).toFixed(3);
                const balance = parseFloat(group.balance_quantity).toFixed(3);

                // --- Part 1: This builds the Summary Table (right side) ---
                const row = `
                    <tr>
                        <td>${group.group_name}</td>
                        <td class="text-end">${allottedQty}</td>
                        <td class="text-end text-danger">${netIssued}</td>
                        <td class="text-end text-success"><strong>${balance}</strong></td>
                    </tr>
                `;
                summaryBody.innerHTML += row;

            });

            const recentTxBody = document.getElementById('recent-tx-table-body');
            recentTxBody.innerHTML = ''; 
            if (data.recentTransactions.length === 0) {
                recentTxBody.innerHTML = '<tr><td colspan="4" class="text-center">No transactions yet.</td></tr>';
            } else {
                data.recentTransactions.forEach(tx => {
                    const row = `
                        <tr>
                            <td>${tx.date}</td>
                            <td>${tx.description}</td>
                            <td class="${tx.movement_type === 'Issue' ? 'text-danger' : 'text-success'}">${tx.movement_type}</td>
                            <td class="text-end">${parseFloat(tx.quantity).toFixed(3)}</td>
                        </tr>
                    `;
                    recentTxBody.innerHTML += row;
                });
            }
            transactionWrapper.style.display = 'block';
        } catch (err) {
            searchError.textContent = err.message;
        } finally {
            searchSpinner.style.display = 'none';
        }
    };

    if (searchBtn) {
        searchBtn.addEventListener('click', fetchWorkOrderData);
        
    }

    // --- MODIFIED: Transaction Form Submission (now shows modal) ---
    if (transactionForm) {
        document.getElementById('control_date').valueAsDate = new Date();

        transactionForm.addEventListener('submit', async (e) => {
            e.preventDefault(); // ALWAYS prevent default submission

            // --- Get values from form to show in modal ---
            document.getElementById('sap_order_number').value=sapSearchInput.value;
            const sap_order_number = document.getElementById('sap_order_number').value;
            const movementType = document.getElementById('movement_type').value;
            const autoCode = autoCodeInput ? autoCodeInput.value : 'N/A';
            const materialId = materialSelect.getValue();
            const materialText = materialId ? materialSelect.options[materialId].text : 'N/A';
            const quantity = document.getElementById('quantity').value;
            const controlNum = document.getElementById('control_number').value;
            const controlDate = document.getElementById('control_date').value;

            // --- Populate modal with values ---
            document.getElementById('confirm_movement_type').textContent = movementType;
            document.getElementById('confirm_movement_code').textContent = autoCode;
            document.getElementById('confirm_material').textContent = materialText;
            document.getElementById('confirm_quantity').textContent = quantity;
            document.getElementById('confirm_control_number').textContent = controlNum;
            document.getElementById('confirm_control_date').textContent = controlDate;

            // --- Show the modal ---
            if (transactionModal) {
                transactionModal.show();
            }
        });
    }

    // --- NEW: "Proceed" button listener (handles the actual fetch) ---
    if (proceedTransactionBtn) {
        proceedTransactionBtn.addEventListener('click', async () => {
            // 1. Hide the modal
            if (transactionModal) {
                transactionModal.hide();
            }
            
            // 2. Run the original submission logic (fetch, etc.)
            txError.textContent = '';
            txSpinner.style.display = 'inline-block';
            submitTransactionBtn.disabled = true;
            
            const formData = new FormData(transactionForm);
            const data = Object.fromEntries(formData.entries());
            
            try {
                const response = await fetch('/transactions/add', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.error || 'Failed to submit.');
                }

                // SUCCESS
                alert(`Transaction successfully recorded against entry '${result.serialNumber}'.`);
                
                // RESET FORM
                if(movementTypeSelect) movementTypeSelect.value = "";
                materialSelect.clear();
                document.getElementById('quantity').value = "";
                document.getElementById('control_number').value = "";
                if(autoCodeInput) autoCodeInput.value = '';
                document.getElementById('control_date').valueAsDate = new Date();
                
                // Refresh the tables
                fetchWorkOrderData(); 

            } catch (err) {
                txError.textContent = err.message;
            } finally {
                txSpinner.style.display = 'none';
                submitTransactionBtn.disabled = false;
            }
        });
    }

    // --- AUTO-SAP-CODE LISTENER (Unchanged) ---
    if (movementTypeSelect) {
        movementTypeSelect.addEventListener('change', () => {
            const selectedMovement = movementTypeSelect.value;
            let movement_type_code = '';
            if (currentWorkOrder && selectedMovement) {
                const sap = currentWorkOrder.sap_order_number;
                const loc = currentWorkOrder.location_type; 
                if (sap.startsWith('51000')) {
                    movement_type_code = (selectedMovement === 'Issue') ? 'Z17' : 'Z18';
                } else if (sap.startsWith('52000') || sap.startsWith('53000') || sap.startsWith('54000')) {
                    if (selectedMovement === 'Issue') {
                        movement_type_code = (loc === 'Plant') ? 'Z19' : 'Z13';
                    } else if (selectedMovement === 'Return') {
                        movement_type_code = (loc === 'Plant') ? 'Z20' : 'Z14';
                    }
                }
            }
            if(autoCodeInput) autoCodeInput.value = movement_type_code;
        });
    }

}); // End of DOMContentLoaded