<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useToast } from 'vue-toastification';
import { useRoute, useRouter } from 'vue-router';
import { generateNcrNumber } from '../functions/generateNCRNum.js';
import { validateNCR } from '../functions/validateNCR.js';
import { DEMO_NCR_ID, DEMO_NCR_NUMBER, loadDemoDataset } from '../functions/demoData.js';
import DemoDataControls from '../components/DemoDataControls.vue';
import axios from 'axios';
import NCRConfirmation from '../components/NCRConfirmation.vue';
import NCRWorkflow from '../components/NCRWorkflow.vue';
import NCRReviewConfirmation from '../components/NCRReviewConfirmation.vue';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';

onMounted(async () => {
    getEmployees();

    const { followUpId, followUpNumber, previousNcrNumber } = route.query;
    if (
        typeof followUpId === 'string' &&
        typeof followUpNumber === 'string' &&
        typeof previousNcrNumber === 'string' &&
        followUpId.trim() &&
        followUpNumber.trim() &&
        previousNcrNumber.trim()
    ) {
        generatedNCR.value = {
            id: followUpId,
            ncrNumber: followUpNumber
        };
        isFollowUpNcr.value = true;
        ncr.ncrNumber = followUpNumber;
        ncr.previousNcrNumber = previousNcrNumber;

        if (route.query.demoFollowUp === DEMO_NCR_ID) {
            isDemoFollowUp.value = true;
            try {
                const { data } = await axios.get(
                    `http://localhost:3000/ncrForms/${encodeURIComponent(followUpId)}`
                );
                if (
                    data.ncrNumber !== followUpNumber ||
                    data.previousNcrNumber !== previousNcrNumber ||
                    data.demoFollowUpOf !== DEMO_NCR_ID
                ) {
                    throw new Error('The demo follow-up NCR does not match the requested record.');
                }
            } catch (loadError) {
                console.error('Failed to load the demo follow-up NCR:', loadError);
                toast.error('The demo follow-up NCR could not be loaded from the NCR Log.');
            }
        }
        return;
    }

    generatedNCR.value = await generateNcrNumber();
    ncr.ncrNumber = generatedNCR.value.ncrNumber;
});

//This line will keep track of where to display errors
const errors = reactive({});
const toast = useToast();
const route = useRoute();
const router = useRouter();
const generatedNCR = ref(null); //Create a box, that vue will keep track of
const includeValidationErrors = ref(false);
const isDemoRecord = ref(false);
const isFollowUpNcr = ref(false);
const isDemoFollowUp = ref(false);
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

//Create a clear ncr function
function resetNCR() {
    isDemoRecord.value = false;
    isFollowUpNcr.value = false;
    isDemoFollowUp.value = false;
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

async function loadQualityDemo() {
    try {
        const demo = await loadDemoDataset(
            'demo-Quality',
            includeValidationErrors.value
        );
        Object.assign(ncr, demo, {
            ncrNumber: DEMO_NCR_NUMBER,
            dateCreated: demo.dateCreated || new Date().toLocaleDateString('en-CA')
        });
        isDemoRecord.value = true;
        Object.keys(errors).forEach(key => delete errors[key]);
        // Automatically check the demo confirmations.
        reviewConfirmed.value = true;
        allowContact.value = true;
        confirmationError.value = '';
    } catch (error) {
        console.error('Failed to load Quality Inspector demo data:', error);
        toast.error('Could not load Quality Inspector demo data.');
    }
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

// Save the NCR after the user confirms.
async function confirmQISubmission() {
    showSubmitConfirmation.value = false;
    await saveNCR(false);
}

//This saves the NCR to the db.json file
async function saveNCR(isDraft = false) {
    try {
        //1 Validate the form first
        const validationErrors = validateNCR(ncr); // Passes the current ncr values from the v-model created form above into the method, which is on another file
        // const isComplete = Object.keys(validationErrors).length === 0;
        
        // Clear old errors
        Object.keys(errors).forEach(key => delete errors[key]);

        // Add new errors to the reactive errors object
        if (!isDraft) {
            Object.assign(errors, validationErrors); //Errors represents the box being tracked inside of CreateNCR, and the return value from validatencr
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

        let generated = generatedNCR.value;
        if (isDemoRecord.value) {
            const [formsResponse, archivesResponse] = await Promise.all([
                axios.get('http://localhost:3000/ncrForms'),
                axios.get('http://localhost:3000/archives')
            ]);
            const demoAlreadyExists = [...formsResponse.data, ...archivesResponse.data].some(record =>
                String(record.id) === DEMO_NCR_ID ||
                record.ncrNumber === DEMO_NCR_NUMBER
            );

            if (demoAlreadyExists) {
                toast.error('The existing TEST-123 demo NCR must be reset before starting a new one.');
                return;
            }

            generated = { id: DEMO_NCR_ID, ncrNumber: DEMO_NCR_NUMBER };
        }

        const newNCR = {
            ...ncr,
            id: generated.id,
            ncrNumber: generated.ncrNumber,
            status: 'Active',
            // stage: isDemoRecord.value
            //     ? isDraft ? 'QI Review' : 'Engineering Review'
            //     : !isComplete
            //     ? 'QI Started'
            //     : ncr.engineeringRequired === 'yes'
            //         ? 'Start Engineering'
            //         : 'QI Complete',

            // QI stage fix: Keep drafts in QI Review and skip Engineering if not required.
            stage: isDraft
                ? 'QI Review'
                : ncr.engineeringRequired === 'yes'
                    ? 'Engineering Review'
                    : 'Operations Review',
        //     ...(isDemoRecord.value ? {
        //         qualityInspector: {
        //             employeeId: ncr.employeeId,
        //             supplier: ncr.supplier,
        //             productId: ncr.productId,
        //             itemDescription: ncr.itemDescription,
        //             processApplicable: ncr.processApplicable,
        //             poOrProdNum: ncr.poOrProdNum,
        //             salesOrderNumber: ncr.salesOrderNumber,
        //             previousNcrNumber: ncr.previousNcrNumber,
        //             defectDescription: ncr.defectDescription,
        //             quantityReceived: ncr.quantityReceived,
        //             quantityDefective: ncr.quantityDefective,
        //             itemMarkedNonconforming: ncr.itemMarkedNonconforming,
        //             engineeringRequired: ncr.engineeringRequired
        //         },
        //         engineering: {},
        //         operations: {}
        //     } : {})
        // };
         // Save Quality Inspector data for both normal and demo NCRs.
            qualityInspector: {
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
            },
            engineering: {},
            operations: {},
            ...(isDemoFollowUp.value ? { demoFollowUpOf: DEMO_NCR_ID } : {})
        };

        // Replace empty optional fields with N/A
        const optionalFields = [
            'poOrProdNum',
            'salesOrderNumber',
            'previousNcrNumber'
        ];

        optionalFields.forEach(field => {
            if (newNCR[field] === '' || newNCR[field] == null) {
                newNCR[field] = 'N/A';
            }
        });

        let response;
        if (isDemoFollowUp.value) {
            const existing = await axios.get(
                `http://localhost:3000/ncrForms/${encodeURIComponent(generated.id)}`
            );
            if (
                existing.data.ncrNumber !== generated.ncrNumber ||
                existing.data.demoFollowUpOf !== DEMO_NCR_ID
            ) {
                throw new Error('The demo follow-up NCR no longer matches this form.');
            }

            response = await axios.put(
                `http://localhost:3000/ncrForms/${encodeURIComponent(generated.id)}`,
                newNCR
            );
        } else {
            response = await axios.post(
                'http://localhost:3000/ncrForms',
                newNCR
            );
        }

        console.log(response.data);

        toast.success(
            isDraft
                ? `NCR ${generated.ncrNumber} saved as draft!`
                : `NCR ${generated.ncrNumber} submitted successfully!`
        );

        // Notify the next department and return to the NCR Log.
        if (!isDraft) {
            const department = ncr.engineeringRequired === 'yes'
                ? 'Engineering Department'
                : 'Purchasing Department';

            toast.info(
                `An email notification will be sent to the ${department} for review.`
            );

            await router.push({ name: 'ncr-log' });
            return;
        }


        if (isDemoFollowUp.value) {
            return;
        }

        resetNCR();

        // Since onMounted() only runs when the Create NCR page mounts,
        // we must generate a new NCR number after saving.
        // The generatedNCR ref stores the current ID and NCR number,
        // allowing us to access and update them throughout the component.
        generatedNCR.value = await generateNcrNumber();
        ncr.ncrNumber = generatedNCR.value.ncrNumber;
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
                <h1 class="h2 mb-2">Create a Non-Conformance Report</h1>
                <p class="text-secondary mb-0">
                  Complete the information below to report a non-conformance.
                </p>
              </div>
              <EmployeeSessionHeader />
            </header>
            <!-- NCR workflow progress -->
            <NCRWorkflow
                stage="QI Review"
                :engineering-required="ncr.engineeringRequired"
            />

            <div class="mb-4">
              <DemoDataControls
                  v-model:include-validation-errors="includeValidationErrors"
                  @load="loadQualityDemo"
              />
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
                      placeholder= "Databse error"
                      readonly
                      v-model="ncr.ncrNumber"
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
                      <option value="" disabled selected>Select a quality inspector</option>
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
                      <span v-if="!isFollowUpNcr" class="optional">(Optional)</span>
                      <span v-else class="required">*</span>
                    </label>
                    <input
                      type="text"
                      class="form-control"
                      id="previousNcrNumber"
                      name="previousNcrNumber"
                      placeholder="If related to a previous NCR"
                      :readonly="isFollowUpNcr"
                      :required="isFollowUpNcr"
                      v-model="ncr.previousNcrNumber"
                    >
                  </div>
                </div>

              <!-- DEFECT INFORMATION -->
       
                <legend class="ncr-section-heading">
                  <i class="fas fa-exclamation-triangle" aria-hidden="true"></i>
                  Defect Information
                </legend>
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
                      placeholder="ex: 3"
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
                      placeholder="ex: 9"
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
                <!-- Review confirmation -->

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
      <!-- Shared Quality Inspection submission confirmation -->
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
        ? 'The quality inspection will be saved, and the NCR will be forwarded to Engineering. An email notification will be sent to the Engineering Department for review.'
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
/* Compact spacing between form sections */
fieldset {
    margin-bottom: 20px;
    padding-bottom: 12px;
    border-bottom: none;
}
</style>
