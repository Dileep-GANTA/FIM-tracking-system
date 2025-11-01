// --- Admin: Material Master Page ---
// Dynamically show/hide sub-category dropdown and filter options
const groupIdSelect = document.getElementById('group_id');
const subGroupDiv = document.getElementById('sub-group-div');
const subGroupSelect = document.getElementById('sub_group_id');

if (groupIdSelect) {
    // Get all possible sub-group options
    const subGroupOptions = subGroupSelect.querySelectorAll('option.sub-group-option');

    groupIdSelect.addEventListener('change', () => {
        const selectedGroupId = groupIdSelect.value;
        let hasMatchingSubgroups = false;
        
        // Always reset the sub-group selection
        subGroupSelect.value = '';

        // Loop over all sub-group <option> tags
        subGroupOptions.forEach(option => {
            // Check if the option's data-group-id matches the selected group
            if (option.dataset.groupId === selectedGroupId) {
                option.style.display = 'block'; // Show this option
                hasMatchingSubgroups = true;
            } else {
                option.style.display = 'none'; // Hide this option
            }
        });

        // Now, show or hide the entire sub-group dropdown
        if (hasMatchingSubgroups) {
            subGroupDiv.style.display = 'block';
        } else {
            subGroupDiv.style.display = 'none';
        }
    });
}
         


    

    // --- Admin: Work Order Page ---
    
    // Confirmation dialog before adding [cite: 10]
    // --- Admin: Work Order Page ---
    
const addWorkOrderForm = document.getElementById('addWorkOrderForm');
const sapOrderInput = document.getElementById("sap_order_number");
const errorMessage = document.getElementById("error-message");
const validPrefixes = [51000, 52000, 53000, 54000];

// Live validation as user types
if (sapOrderInput) {
    sapOrderInput.addEventListener("input", function() {
        const isValid = validPrefixes.some(prefix => this.value.startsWith(prefix));
        if (!isValid && this.value.length > 0) {
            errorMessage.textContent = `Input must start with "${validPrefixes.join(", ")}".`;
        } else {
            errorMessage.textContent = "";
        }
    });
}

// Form submission listener
if (addWorkOrderForm) {
    // Get the modal and its elements
    const confirmModalElement = document.getElementById('confirmWorkOrderModal');
    
    // Check if modal element exists before creating an instance
    if (confirmModalElement) {
        const confirmModal = new bootstrap.Modal(confirmModalElement);

        addWorkOrderForm.addEventListener('submit', function(event) {
            // ALWAYS prevent the default form submission first
            event.preventDefault(); 
            
            // 1. --- Run Validation ---
            const sapValue = sapOrderInput.value;
            const isValid = validPrefixes.some(prefix => sapValue.startsWith(prefix));

            // Check prefix and length [cite: 2]
            if (!isValid || sapValue.length !== 10) {
                errorMessage.textContent = "Invalid SAP Order Number. Must be 10 digits and start with 51000, 52000, 53000, or 54000.";
                return; // Stop if invalid
            } else {
                errorMessage.textContent = ""; // Clear error
            }

            // 2. --- If Valid, Populate Modal ---
            document.getElementById('confirm_sap_number').textContent = sapValue;
            document.getElementById('confirm_sap_date').textContent = document.getElementById('sap_order_date').value;
            document.getElementById('confirm_wo_number').textContent = document.getElementById('work_order_number').value;
            document.getElementById('confirm_wo_date').textContent = document.getElementById('work_order_date').value || 'N/A';
            document.getElementById('confirm_description').textContent = document.getElementById('work_order_description').value || 'N/A';
            document.getElementById('confirm_vendor_name').textContent = `${document.getElementById('vendor_name').value} (${document.getElementById('vendor_code').value || 'N/A'})`; 
            document.getElementById('confirm_period').textContent = `${document.getElementById('start_date').value} to ${document.getElementById('end_date').value}`; 
            document.getElementById('confirm_location').textContent = document.getElementById('location_type').value; 

            // Populate allotments
            document.getElementById('confirm_allot_g1').textContent = document.getElementById('allot_g1').value; 
            document.getElementById('confirm_allot_g2').textContent = document.getElementById('allot_g2').value; 
            document.getElementById('confirm_allot_g3').textContent = document.getElementById('allot_g3').value; 
            document.getElementById('confirm_allot_g4').textContent = document.getElementById('allot_g4').value; 
            document.getElementById('confirm_allot_g5').textContent = document.getElementById('allot_g5').value; 
            document.getElementById('confirm_allot_g6').textContent = document.getElementById('allot_g6').value; 

            // 3. --- Show Modal ---
            confirmModal.show();
        });
    }

 const amendWorkOrderForm = document.getElementById('amendWorkOrderForm');
const amendModalElement = document.getElementById('amendWorkOrderModal');
const proceedAmendBtn = document.getElementById('proceedAmendBtn');
let amendModal;

if (amendModalElement) {
    amendModal = new bootstrap.Modal(amendModalElement);
}

// Intercept the "Amend" form submission
if (amendWorkOrderForm) {
    amendWorkOrderForm.addEventListener('submit', function(event) {
        // Stop the form from submitting
        event.preventDefault();

        // Get all the values from the form
        const sapToAmend = document.getElementById('amend_sap_order_number').value;
       
        const amendG1 = document.getElementById('amend_g1').value;
        const amendG2 = document.getElementById('amend_g2').value;
        const amendG3 = document.getElementById('amend_g3').value;
        const amendG4 = document.getElementById('amend_g4').value;
        const amendG5 = document.getElementById('amend_g5').value;
        const amendG6 = document.getElementById('amend_g6').value;

        // Populate the modal
        document.getElementById('confirm_amend_sap_number').textContent = sapToAmend;
        
        // Use "No Change" if fields are empty
       
        document.getElementById('confirm_amend_g1').textContent = amendG1 || "No Change";
        document.getElementById('confirm_amend_g2').textContent = amendG2 || "No Change";
        document.getElementById('confirm_amend_g3').textContent = amendG3 || "No Change";
        document.getElementById('confirm_amend_g4').textContent = amendG4 || "No Change";
        document.getElementById('confirm_amend_g5').textContent = amendG5 || "No Change";
        document.getElementById('confirm_amend_g6').textContent = amendG6 || "No Change";

        // Show the modal
        if (amendModal) {
            amendModal.show();
        }
    });
}




// Add listener for the "Proceed" button INSIDE the amend modal
if (proceedAmendBtn) {
    proceedAmendBtn.addEventListener('click', function() {
        // Hide the modal and submit the form
        if (amendModal) {
            amendModal.hide();
        }
        amendWorkOrderForm.submit();
    });
}





const amendWorkOrderDateForm = document.getElementById('amendWorkOrderDateForm');
const amendDateModalElement = document.getElementById('amendWorkOrderDateModal');
const proceedAmendDateBtn = document.getElementById('proceedAmendDateBtn');
let amendDateModal;

if (amendDateModalElement) {
    amendDateModal = new bootstrap.Modal(amendDateModalElement);
}

// Intercept the "Amend Date" form submission
if (amendWorkOrderDateForm) {
    amendWorkOrderDateForm.addEventListener('submit', function(event) {
        event.preventDefault(); // Stop submission

        // Get values
        const sapToAmendDate = document.getElementById('amend_date_sap_order_number').value;
        const newEndDate = document.getElementById('amend_date_new_end_date').value;

        // Populate modal
        document.getElementById('confirm_amend_date_sap_number').textContent = sapToAmendDate;
        document.getElementById('confirm_amend_date_new_end_date').textContent = newEndDate;

        // Show modal
        if (amendDateModal) {
            amendDateModal.show();
        }
    });
}

// Add listener for the "Proceed" button INSIDE the amend date modal
if (proceedAmendDateBtn) {
    proceedAmendDateBtn.addEventListener('click', function() {
        if (amendDateModal) {
            amendDateModal.hide();
        }
        amendWorkOrderDateForm.submit(); // Submit the date form
    });
}













    // Add listener for the "Proceed" button INSIDE the modal
    const proceedBtn = document.getElementById('proceedSubmitBtn');
    if (proceedBtn) {
        proceedBtn.addEventListener('click', function() {
            // This is now the ONLY place the form is submitted
            addWorkOrderForm.submit();
        });
    }
}


        document.getElementById("sap_order_number").addEventListener("input", function() {
        const errorMessage = document.getElementById("error-message");
        
        const validPrefixes = [51000, 52000,53000,54000];

        const isValid = validPrefixes.some(prefix => this.value.startsWith(prefix));

        if ( !isValid && this.value.length > 0) {
            errorMessage.textContent = `Input must start with "${validPrefixes.join("or")}".`;
        } else {
            errorMessage.textContent = "";
        }
        });

        document.getElementById("addWorkOrderForm").onsubmit = function(event) {
        const sap_number = document.getElementById("sap_order_number");
        const errorMessage = document.getElementById("error-message");
        const sap_value = sap_number.value;
        const validPrefixes = [51000, 52000,53000,54000];

        const isValid = validPrefixes.some(prefix => sap_value.startsWith(prefix));

        
        // Add more validation rules as needed

        if (!isValid) {
            errorMessage.textContent = `invalid sap order number`;

            event.preventDefault(); // Prevent form submission if invalid
        }
        else {
        // Clear error message if it's valid
        errorMessage.textContent = ""; 
    }
    };



   