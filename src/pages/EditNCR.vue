<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useToast } from 'vue-toastification';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { validateNCR } from '../functions/validateNCR.js';
import axios from 'axios';
import NCRConfirmation from '../components/NCRConfirmation.vue';
import NCRWorkflow from '../components/NCRWorkflow.vue';
import NCRReviewConfirmation from '../components/NCRReviewConfirmation.vue';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';

onMounted(() => {
    getEmployees();
    getNCR();
});

//This line will keep track of where to display errors
const errors = reactive({});
const toast = useToast();

// Get the NCR ID from the URL so we know which report to edit
const route = useRoute();
const router = useRouter();
const ncrId = route.query.id;

// Control the QI submission confirmation popup.
const showSubmitConfirmation = ref(false);
// Review confirmation and contact preference
const reviewConfirmed = ref(false);
const allowContact = ref(true);
const confirmationError = ref('');

// Employee dropdown data
const employees = ref([]);

async function getEmployees() {
    const response = await axios.get('http://localhost:3000/employees');

    employees.value = response.data;
}

//Get existing NCR from the database
async function getNCR() {
  try {
    const response = await axios.get(`http://localhost:3000/ncrForms/${ncrId}`);

    //Copy the exsisting NCR information into our form
    //Vue's model will display these values in the inputs
    //This method is how edit gets populated
    // Object.assign(ncr, response.data)
    // Load the NCR and its saved Quality Inspector information.
    Object.assign(ncr, response.data, response.data.qualityInspector || {});
  }
  catch (error)
  {
    console.error('Failed to load NCR:', error);
    toast.error('Failed to load NCR.');
  }
}

//Create a clear ncr function
function resetNCR() {
    Object.assign(ncr, {
        ncrNumber: '',
        dateCreated: new Date().toLocaleDateString('en-CA'),
        employeeId: '',
        supplier: '',
        poOrProdNum: '',
        salesOrderNumber: '',
        processApplicable: '',
        productId: '',
        itemDescription: '',
        defectDescription: '',
        quantityReceived: null,
        quantityDefective: null,
        itemMarkedNonconforming: '',
        engineeringRequired: '',
        previousNcrNumber: null
    });

    // Clear validation errors
    Object.keys(errors).forEach(key => delete errors[key]);
}

// NCR form information, this is what helps the v-model feature sync up inputs on the html to the variables where data can be stored
const ncr = reactive({
    ncrNumber: '',
    dateCreated: new Date().toLocaleDateString('en-CA'), //Takes only todays date
    employeeId: '',
    supplier: '',
    poOrProdNum: '',
    salesOrderNumber: '',
    processApplicable: '',
    productId: '',
    itemDescription: '',
    defectDescription: '',
    quantityReceived: null,
    quantityDefective: null,
    itemMarkedNonconforming: '',
    engineeringRequired: '',
    previousNcrNumber: null
});

// Validate the form before opening the confirmation popup.
function openSubmitConfirmation() {
    // Clear previous validation errors.
    Object.keys(errors).forEach(key => delete errors[key]);

    Object.assign(errors, validateNCR(ncr));

    if (Object.keys(errors).length > 0) {
        toast.error('Please correct the required fields.');

        const firstError = Object.keys(errors)[0];
        const input = document.getElementById(firstError);

        if (input) {
            input.scrollIntoView({
                behavior: 'smooth',
                block: 'center'
            });

            input.focus({ preventScroll: true });
        }

        return;
    }
    // Ensure the employee confirms the accuracy of the review
    confirmationError.value = '';

    if (!reviewConfirmed.value) {
        confirmationError.value =
            'Please confirm that you have reviewed the information.';

        document.getElementById('reviewConfirmed')?.focus();
        return;
    }
    showSubmitConfirmation.value = true;
}

// Save the updated NCR after confirmation.
async function confirmQISubmission() {
    showSubmitConfirmation.value = false;
    await saveNCR(false);
} 

//This saves the NCR to the db.json file
async function saveNCR(isDraft = false) {
    try {
        // Clear old validation errors.
        Object.keys(errors).forEach(key => delete errors[key]);

        // Only validate required fields when submitting.
        if (!isDraft) {
        //1 Validate the form first
        const validationErrors = validateNCR(ncr); // Passes the current ncr values from the v-model created form above into the method, which is on another file
        
        // Clear old errors
        Object.keys(errors).forEach(key => delete errors[key]);

        // Add new errors to the reactive errors object
        Object.assign(errors, validationErrors); //Errors represents the box being tracked inside of CreateNCR, and the return value from validatencr

        // Required field validation is only needed when submitting.
        if (!isDraft) {
            Object.assign(errors, validationErrors);
        }

        // Stop if any validation errors exist
        if (!isDraft && Object.keys(errors).length > 0) {
            toast.error('Please correct the required fields.');

            // Find the first field with an error
            const firstError = Object.keys(errors)[0];

            // Find the matching HTML input
            const input = document.getElementById(firstError);

            if (input) {
                // Scroll to the input
                input.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center'
                });
            
                // Focus on the input without interrupting the scroll
                input.focus({ preventScroll: true });
            }
        
            return;
        }
      }

        // Replace empty optional fields with N/A
        const optionalFields = [
            'poOrProdNum',
            'salesOrderNumber',
            'previousNcrNumber'
        ];

        // Copy the existing NCR information so we can update it
        // const updatedNCR = {
        //     ...ncr
        // };

        // Copy the existing NCR information so we can update it
        const updatedNCR = {
            ...ncr,

            // QI stage fix: Move to the correct department after submission.
            // Keep drafts in QI Review until the inspector submits.
            stage: isDraft
                ? 'QI Review'
                : ncr.engineeringRequired === 'yes'
                    ? 'Engineering Review'
                    : 'Operations Review',

            status: 'Active',

            // Keep the nested Quality Inspector information updated.
            qualityInspector: {
                ...ncr.qualityInspector,
                employeeId: ncr.employeeId,
                supplier: ncr.supplier,
                productId: ncr.productId,
                itemDescription: ncr.itemDescription,
                processApplicable: ncr.processApplicable,
                poOrProdNum: ncr.poOrProdNum,
                salesOrderNumber: ncr.salesOrderNumber,
                previousNcrNumber: ncr.previousNcrNumber,
                defectDescription: ncr.defectDescription,
                quantityReceived: ncr.quantityReceived,
                quantityDefective: ncr.quantityDefective,
                itemMarkedNonconforming: ncr.itemMarkedNonconforming,
                engineeringRequired: ncr.engineeringRequired
            }
        };

        // Leave optional fields empty when saving a draft.
        if (!isDraft) {
        optionalFields.forEach(field => {
            if (updatedNCR[field] === '' || updatedNCR[field] == null) {
                updatedNCR[field] = 'N/A';
            }
        });
      }

        const response = await axios.patch(
            `http://localhost:3000/ncrForms/${ncrId}`,
            updatedNCR
        );

        console.log(response.data);

        // Display a message based on the selected action.
        toast.success(
            isDraft
                ? `NCR ${ncr.ncrNumber} saved as draft!`
                : `NCR ${ncr.ncrNumber} submitted successfully!`
        );

        // Notify the next department after submission.
        if (!isDraft) {
            const department = ncr.engineeringRequired === 'yes'
                ? 'Engineering Department'
                : 'Purchasing / Operations Department';

            toast.info(
                `An email notification will be sent to the ${department} for review. (Simulation)`
            );

            await router.push({ name: 'ncr-log' });
        }
    } catch (error) {
        console.error(error);

        toast.error('Failed to save NCR.');
    }
}

</script>

<template>
  <main>
    <div class="row justify-content-center">
      <div class="col-12">
        <section class="p-4 p-md-5">

            <!-- HEADER -->
            <header class="form-header mb-4">
              <div class="header-content">
                <span class="header-extra">QUALITY MANAGEMENT NCR</span>
                <h1 class="h2 mb-2">Edit Non-Conformance Report</h1>
                <p class="text-secondary mb-0">
                  Review and update the information for this non-conformance report.
                </p>
              </div>
              <EmployeeSessionHeader />
            </header>
            <!-- NCR workflow progress -->
            <NCRWorkflow
                :stage="ncr.stage || 'QI Review'"
                :engineering-required="ncr.engineeringRequired"
            />

            <!-- View Details button above the QI form -->
            <div class="d-flex justify-content-end mb-4">
                <RouterLink
                    :to="{ name: 'details', query: { id: ncrId } }"
                    class="btn btn-primary ncr-btn"
                >
                    <i class="fas fa-eye" aria-hidden="true"></i>
                    View Details
                </RouterLink>
            </div>

            <p class="required-note">
              <span class="required">*</span> Required field
            </p>

            <form id="create-form" @submit.prevent="openSubmitConfirmation" novalidate>

              <!-- REPORT INFORMATION -->
                <legend class="ncr-section-heading">
                  <i class="fas fa-clipboard-list" aria-hidden="true"></i>
                  NCR Information</legend>

                <div class="row g-3">
                  <div class="col-12 col-md-4">
                    <label for="ncrNumber" class="form-label">NCR Number</label>
                    <input
                      type="text"
                      class="form-control"
                      id="ncrNumber"
                      name="ncrNumber"
                      :value="ncr.ncrNumber"
                      placeholder="Assigned when report submited"
                      readonly
                    >
                  </div>

                  <div class="col-12 col-md-4">
                    <label for="dateCreated" class="form-label">Date Created</label>
                    <input
                      type="date"
                      class="form-control"
                      id="dateCreated"
                      name="dateCreated"
                      :value="ncr.dateCreated"
                      readonly
                    >
                  </div>

                  <div class="col-12 col-md-4">
                    <label for="employeeId" class="form-label">
                      Employee <span class="required">*</span>
                    </label>
                    <select
                      class="form-select"
                      id="employeeId"
                      name="employeeId"
                      v-model="ncr.employeeId"
                      required
                    >
                      <option value="" disabled selected>Select an employee</option>
                      <option
                        v-for="employee in employees"
                            :key="employee.id"
                            :value="employee.id">
                             {{ employee.firstName }} 
                         </option>
                    </select>
                    <small
                        v-if="errors.employeeId"
                        class="text-danger"
                    >
                        {{ errors.employeeId }}
                    </small>
                  </div>
                </div>
             

              <!-- SUPPLIER & PRODUCT INFORMATION -->
             
                <legend class="ncr-section-heading">
                  <i class="fas fa-box" aria-hidden="true"></i>
                  Supplier &amp; Product Information
                </legend>

                <div class="row g-3">
                  <div class="col-12 col-md-6">
                    <label for="supplier" class="form-label">
                      Supplier <span class="required">*</span>
                    </label>
                    <input
                      type="text"
                      class="form-control"
                      id="supplier"
                      name="supplier"
                      placeholder="Place the name of the suplier eg: Brampton Tech"
                      required
                      v-model="ncr.supplier"
                    >
                    <small v-if="errors.supplier" class="text-danger">{{ errors.supplier }}</small>
                  </div>

                  <div class="col-12 col-md-6">
                    <label for="productId" class="form-label">
                      Product ID / SAP Number <span class="required">*</span>
                    </label>
                    <input
                      type="text"
                      class="form-control"
                      id="productId"
                      name="productId"
                      placeholder="Type in the Product ID, eg: 344319"
                      required
                      v-model="ncr.productId"
                    >
                    <small v-if="errors.productId" class="text-danger">{{ errors.productId }}</small>
                  </div>

                  <div class="col-12">
                    <label for="itemDescription" class="form-label">
                      Item Description <span class="required">*</span>
                    </label>
                    <input
                      type="text"
                      class="form-control"
                      id="itemDescription"
                      name="itemDescription"
                      placeholder="Describe the item. eg: A powderized screw length 4 inches"
                      required
                      v-model="ncr.itemDescription"
                    >
                    <small v-if="errors.itemDescription" class="text-danger">{{ errors.itemDescription }}</small>
                  </div>

                  <div class="col-12 col-md-6">
                    <label for="poOrProdNum" class="form-label">
                      Purchase Order / Production Number
                      <span class="optional">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      class="form-control"
                      id="poOrProdNum"
                      name="poOrProdNum"
                      placeholder="Type in the appropriate number eg: 233454841"
                      v-model="ncr.poOrProdNum"
                    >
                  </div>

                  <div class="col-12 col-md-6">
                    <label for="salesOrderNumber" class="form-label">
                      Sales Order Number
                      <span class="optional">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      class="form-control"
                      id="salesOrderNumber"
                      name="salesOrderNumber"
                      placeholder="Enter the sales number eg: GN344877"
                      v-model="ncr.salesOrderNumber"
                    >
                  </div>

                  <div class="col-12">
                    <label for="previousNcrNumber" class="form-label">
                      Previous NCR Number
                      <span class="optional">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      class="form-control"
                      id="previousNcrNumber"
                      name="previousNcrNumber"
                      placeholder="If related to a previous NCR"
                      v-model="ncr.previousNcrNumber"
                    >
                  </div>
                </div>
              

              <!-- DEFECT INFORMATION -->
            
                <legend class="ncr-section-heading">
                  <i class="fas fa-exclamation-triangle" aria-hidden="true"></i>
                  Defect Information</legend>
                <div class="row g-3">

                  <div class="col-12 col-md-4">
                    <fieldset>
                      <legend class="form-label fs-6">
                        Item Marked Nonconforming
                        <span class="required">*</span>
                      </legend>

                      <div class="d-flex gap-3">
                        <div class="form-check">
                          <input
                            class="form-check-input"
                            type="radio"
                            id="nonconformingYes"
                            name="itemMarkedNonconforming"
                            value="yes"
                            required
                            v-model="ncr.itemMarkedNonconforming"
                          >
                          <label class="form-check-label" for="nonconformingYes">
                            Yes
                          </label>
                        </div>

                        <div class="form-check">
                          <input
                            class="form-check-input"
                            type="radio"
                            id="nonconformingNo"
                            name="itemMarkedNonconforming"
                            value="no"
                            v-model="ncr.itemMarkedNonconforming"
                          >
                          <label class="form-check-label" for="nonconformingNo">
                            No
                          </label>
                        </div>
                        <small v-if="errors.itemMarkedNonconforming" class="text-danger">{{ errors.itemMarkedNonconforming }}</small>
                      </div>
                    </fieldset>
                  </div>

                  <div class="col-12 col-md-4">
                    <label for="quantityReceived" class="form-label">
                      Quantity Received <span class="required">*</span>
                    </label>
                    <input
                      type="number"
                      class="form-control"
                      id="quantityReceived"
                      name="quantityReceived"
                      min="0"
                      step="1"
                      required
                      placeholder="type in a number ex: 12 units"
                      v-model="ncr.quantityReceived"
                    >
                    <small v-if="errors.quantityReceived" class="text-danger">{{ errors.quantityReceived }}</small>
                  </div>

                  <div class="col-12 col-md-4">
                    <label for="quantityDefective" class="form-label">
                      Quantity Defective <span class="required">*</span>
                    </label>
                    <input
                      type="number"
                      class="form-control"
                      id="quantityDefective"
                      name="quantityDefective"
                      min="0"
                      step="1"
                      required
                      placeholder="type in number ex: 9 units"
                      v-model="ncr.quantityDefective"
                    >
                    <small v-if="errors.quantityDefective" class="text-danger">{{ errors.quantityDefective }}</small>
                  </div>

                  <div class="col-12">
                    <label for="defectDescription" class="form-label">
                      Defect Description <span class="required">*</span>
                    </label>
                    <textarea
                      class="form-control"
                      id="defectDescription"
                      name="defectDescription"
                      rows="4"
                      placeholder="Describe the defect... eg: The welded joints dont meet ISO standards"
                      required
                      v-model="ncr.defectDescription"
                    ></textarea>
                    <small v-if="errors.defectDescription" class="text-danger">{{ errors.defectDescription }}</small>
                  </div>
                </div>  
            

              <!-- ENGINEERING REVIEW -->
                <legend class="ncr-section-heading">
                  <i class="fas fa-cogs" aria-hidden="true"></i>
                  Engineering Review
                </legend>

                <div class="row g-3">
                  <div class="col-12 col-md-6">
                    <fieldset>
                      <legend class="form-label fs-6">
                        Process Applicable <span class="required">*</span>
                      </legend>

                      <div class="d-flex flex-column gap-3">
                        <div class="form-check">
                          <input
                            class="form-check-input"
                            type="radio"
                            id="processSupplier"
                            name="processApplicable"
                            value="supplier-rec-insp"
                            required
                            v-model="ncr.processApplicable"

                          >
                          <label class="form-check-label" for="processSupplier">
                            Supplier / Receiving Inspection
                          </label>
                        </div>

                        <div class="form-check">
                          <input
                            class="form-check-input"
                            type="radio"
                            id="processWip"
                            name="processApplicable"
                            value="wip-production-order"
                            v-model="ncr.processApplicable"
                          >
                          <label class="form-check-label" for="processWip">
                            WIP / Production Order
                          </label>
                        </div>
                        <small v-if="errors.processApplicable" class="text-danger">{{ errors.processApplicable }}</small>
                      </div>
                    </fieldset>
                  </div>

                  <div class="col-12 col-md-6">
                    <fieldset>
                      <legend class="form-label fs-6">
                        Engineering Review Required?
                        <span class="required">*</span>
                      </legend>

                      <div class="d-flex gap-4">
                        <div class="form-check">
                          <input
                            class="form-check-input"
                            type="radio"
                            id="engineeringYes"
                            name="engineeringRequired"
                            value="yes"
                            required
                            v-model="ncr.engineeringRequired"
                          >
                          <label class="form-check-label" for="engineeringYes">
                            Yes
                          </label>
                        </div>

                        <div class="form-check">
                          <input
                            class="form-check-input"
                            type="radio"
                            id="engineeringNo"
                            name="engineeringRequired"
                            value="no"
                            v-model="ncr.engineeringRequired"
                          >
                          <label class="form-check-label" for="engineeringNo">
                            No
                          </label>
                        </div>
                        <small v-if="errors.engineeringRequired" class="text-danger">{{ errors.engineeringRequired }}</small>
                      </div>
                    </fieldset>
                  </div>
                  <!-- Review confirmation -->
                <NCRReviewConfirmation
                    v-model="reviewConfirmed"
                    v-model:allow-contact="allowContact"
                    :error="confirmationError"
                    :message="ncr.engineeringRequired === 'yes'
                        ? 'An email notification will be sent to the Engineering department after submission.'
                        : ncr.engineeringRequired === 'no'
                            ? 'An email notification will be sent to the Purchasing / Operations department after submission.'
                            : 'An email notification will be sent to the appropriate department after submission.'"
                    @update:model-value="confirmationError = ''"
                />
                </div>

              <!-- FORM MESSAGES -->
              <p
                id="form-message"
                class="mb-3"
                role="status"
                aria-live="polite"
              ></p>

              <!-- ACTION BUTTONS - Shared NCR button styles -->
              <div class="ncr-form-actions">

                  <RouterLink
                    :to="{ name: 'ncr-log' }"
                    class="btn btn-outline-secondary ncr-btn me-md-auto"
                >
                    <i class="fas fa-times" aria-hidden="true"></i>
                    Cancel
                </RouterLink>

                  <button
                      type="button"
                      class="btn ncr-btn ncr-btn-secondary"
                      @click="saveNCR(true)"
                  >
                      <i class="fas fa-save" aria-hidden="true"></i>
                      Save as Draft
                  </button>

                  <button type="submit" class="btn btn-primary ncr-btn">
                      <i class="fas fa-paper-plane" aria-hidden="true"></i>
                      Submit
                  </button>

              </div>

            </form>
        </section>
      </div>
    </div>
    <!-- Shared QI submission confirmation -->
    <NCRConfirmation
        :open="showSubmitConfirmation"
        title="Confirm QI Submission"
        question="Are you sure you want to submit this quality inspection?"
        :ncr-number="ncr.ncrNumber"
        current-stage="QI Review"
        :next-stage="ncr.engineeringRequired === 'yes'
            ? 'Engineering Review'
            : 'Operations Review'"
        :message="ncr.engineeringRequired === 'yes'
            ? 'The quality inspection will be updated, and the NCR will be forwarded to Engineering. An email notification will be sent to the Engineering Department for review.'
            : 'Engineering review is not required. The NCR will be forwarded directly to Purchasing, and an email notification will be sent to the department for review.'"
        @cancel="showSubmitConfirmation = false"
        @confirm="confirmQISubmission"
    />
  </main>
</template>

<style scoped>
.content {
  background-color: #fff;
}

.content .form-control,
.content .form-select {
  background-color: #f3f4f6;
}

.action-buttons {
    padding-top: 12px;
}

.action-buttons .btn {
    padding: 11px 20px;
    font-weight: 600;
    border-radius: 7px;
}

.action-buttons .btn-primary {
    background: #193b59;
    border-color: #193b59;
}

.action-buttons .btn-primary:hover {
    background: #285779;
    border-color: #285779;
}
/* Reduce unnecessary spacing between form sections */
fieldset {
    margin-bottom: 20px;
    padding-bottom: 12px;
    border-bottom: none;
}
</style>
