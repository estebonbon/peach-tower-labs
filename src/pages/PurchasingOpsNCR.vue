<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'vue-toastification';
import axios from 'axios';
import { DEMO_NCR_ID, loadDemoDataset } from '../functions/demoData.js';
import DemoDataControls from '../components/DemoDataControls.vue';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';
import NCRConfirmation from '../components/NCRConfirmation.vue';
import NCRWorkflow from '../components/NCRWorkflow.vue';
import NCRSummary from '../components/NCRSummary.vue';
import NCRReviewConfirmation from '../components/NCRReviewConfirmation.vue';

const toast = useToast();
const route = useRoute();
const router = useRouter();

const errors = reactive({});
const ncrForms = ref([]);
const selectedNcrId = ref('');
const today = new Date().toLocaleDateString('en-CA');
const includeValidationErrors = ref(false);
// Review confirmation and contact preference
const reviewConfirmed = ref(false);
const allowContact = ref(true);
const confirmationError = ref('');

// Control the Purchasing submission confirmation popup.
const showSubmitConfirmation = ref(false);

const ncr = reactive({
    id: '',
    ncrNumber: '',
    status: '',
    stage: '',
    qualityInspector: {},
    engineering: {},
    operations: {}
});

const purchasingReview = reactive({
    purchasingDecision: '',
    carRaised: '',
    carNumber: '',
    followUpRequired: '',
    followUpType: '',
    expectedDate: '',
    operationsManagerName: '',
    operationsManagerDate: today
});

onMounted(getNcrForms);

async function getNcrForms() {
    try {
        const response = await axios.get('http://localhost:3000/ncrForms');
        ncrForms.value = response.data;

        const requestedNcrId = typeof route.query.id === 'string'
            ? route.query.id
            : '';

        if (requestedNcrId) {
            const requestedNcr = ncrForms.value.find(
                record => String(record.id) === requestedNcrId
            );

            if (
                requestedNcr?.stage === 'Operations Review' ||
                requestedNcr?.stage === 'Operations Draft'
            ) {
                selectedNcrId.value = requestedNcrId;
            }
        }
    } catch (error) {
        console.error(error);
        toast.error('Could not load NCR records.');
    }
}

const selectedNcr = computed(() => {
    return ncrForms.value.find(
        record => String(record.id) === String(selectedNcrId.value)
    );
});

const isDemoRecord = computed(() => String(selectedNcr.value?.id) === DEMO_NCR_ID);

const canEditReview = computed(() => (
    selectedNcr.value?.stage === 'Operations Review' ||
    selectedNcr.value?.stage === 'Operations Draft'
));

async function loadOperationsDemo() {
    try {
        const demo = await loadDemoDataset(
            'demo-Operations',
            includeValidationErrors.value
        );
        Object.assign(purchasingReview, demo);
        clearErrors();
        // Automatically check the demo confirmations.
        reviewConfirmed.value = true;
        allowContact.value = true;
        confirmationError.value = '';
    } catch (error) {
        console.error('Failed to load Purchasing / Operations demo data:', error);
        toast.error('Could not load Purchasing / Operations demo data.');
    }
}

watch(selectedNcr, (selectedRecord) => {
    if (!selectedRecord) {
        return;
    }

    Object.assign(ncr, selectedRecord);
    ncr.engineering = { ...(selectedRecord.engineering || {}) };
    ncr.operations = { ...(selectedRecord.operations || {}) };

    const savedReview = selectedRecord.operations || {};
    Object.assign(purchasingReview, {
        purchasingDecision: savedReview.purchasingDecision || '',
        carRaised: savedReview.carRaised || '',
        carNumber: savedReview.carRaised === 'yes'
            ? savedReview.carNumber || ''
            : '',
        followUpRequired: savedReview.followUpRequired || '',
        followUpType: savedReview.followUpRequired === 'yes'
            ? savedReview.followUpType || ''
            : '',
        expectedDate: savedReview.followUpRequired === 'yes'
            ? savedReview.expectedDate || ''
            : '',
        operationsManagerName: savedReview.operationsManagerName || '',
        operationsManagerDate: savedReview.operationsManagerDate || today
    });
});

watch(() => purchasingReview.carRaised, (value) => {
    if (value !== 'yes') {
        purchasingReview.carNumber = '';
    }
});

watch(() => purchasingReview.followUpRequired, (value) => {
    if (value !== 'yes') {
        purchasingReview.followUpType = '';
        purchasingReview.expectedDate = '';
    }
});

function clearErrors() {
    Object.keys(errors).forEach(key => delete errors[key]);
}

function validateReview() {
    clearErrors();

    if (!selectedNcrId.value) {
        errors.selectedNcrId = 'Select an NCR to review.';
    }

    if (!purchasingReview.purchasingDecision) {
        errors.purchasingDecision = 'Select a purchasing decision.';
    }

    if (!purchasingReview.carRaised) {
        errors.carRaised = 'Select whether a CAR was raised.';
    } else if (
        purchasingReview.carRaised === 'yes' &&
        !purchasingReview.carNumber.trim()
    ) {
        errors.carNumber = 'Enter the CAR number.';
    }

    if (!purchasingReview.followUpRequired) {
        errors.followUpRequired = 'Select whether follow-up is required.';
    } else if (purchasingReview.followUpRequired === 'yes') {
        if (!purchasingReview.followUpType.trim()) {
            errors.followUpType = 'Enter the follow-up type.';
        }
        if (!purchasingReview.expectedDate) {
            errors.expectedDate = 'Select an expected date.';
        }
    }

    if (!purchasingReview.operationsManagerName.trim()) {
        errors.operationsManagerName = 'Enter the Operations Manager name.';
    }

    if (!purchasingReview.operationsManagerDate) {
        errors.operationsManagerDate = 'Select the review date.';
    }

    return Object.keys(errors).length === 0;
}

function focusFirstError() {
    const firstError = Object.keys(errors)[0];
    if (!firstError) {
        return;
    }

    const input = document.getElementById(firstError);
    if (input) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input.focus({ preventScroll: true });
    }
}

// Validate the review before opening the confirmation popup.
function openSubmitConfirmation() {
    if (!canEditReview.value || !selectedNcr.value) {
        return;
    }

    if (!validateReview()) {
        toast.error('Please correct the required fields.');
        focusFirstError();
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

// Save the review after the user confirms.
async function confirmOperationsSubmission() {
    showSubmitConfirmation.value = false;
    await saveReview(false);
}

async function saveReview(isDraft = false) {
    if (!canEditReview.value) {
        toast.error('Purchasing reviews can only be saved from Operations Review or Operations Draft.');
        return;
    }

    if (!isDraft && !validateReview()) {
        toast.error('Please correct the required fields.');
        focusFirstError();
        return;
    }

    if (isDraft) {
        clearErrors();
    }

    if (!selectedNcr.value) {
        toast.error('Select an NCR before saving.');
        return;
    }

    try {
        const reviewInformation = {
            ncrId: selectedNcr.value.id,
            ncrNumber: selectedNcr.value.ncrNumber,
            purchasingDecision: purchasingReview.purchasingDecision,
            carRaised: purchasingReview.carRaised,
            carNumber: purchasingReview.carRaised === 'yes'
                ? purchasingReview.carNumber.trim()
                : '',
            followUpRequired: purchasingReview.followUpRequired,
            followUpType: purchasingReview.followUpRequired === 'yes'
                ? purchasingReview.followUpType.trim()
                : '',
            expectedDate: purchasingReview.followUpRequired === 'yes'
                ? purchasingReview.expectedDate
                : '',
            operationsManagerName: purchasingReview.operationsManagerName.trim(),
            operationsManagerDate: purchasingReview.operationsManagerDate
        };

        const updatedNcr = {
            ...selectedNcr.value,
            operations: reviewInformation,
            stage: isDraft ? 'Operations Draft' : 'Final Review'
        };

        await axios.put(
            `http://localhost:3000/ncrForms/${selectedNcrId.value}`,
            updatedNcr
        );

        toast.success(
            isDraft
                ? 'Purchasing / Operations review saved as draft!'
                : 'Purchasing / Operations review submitted successfully!'
        );

        if (isDraft) {
            await getNcrForms();
        } else {
            // Notify the Quality Inspector for final review.
            toast.info(
                'An email notification will be sent to the Quality Inspection Department for final review.'
            );

            await router.push({ name: 'ncr-log' });
        }
    } catch (error) {
        console.error(error);
        toast.error('Failed to save the purchasing review.');
    }
}

function cancelReview() {
    if (selectedNcr.value?.operations) {
        Object.assign(purchasingReview, {
            purchasingDecision: selectedNcr.value.operations.purchasingDecision || '',
            carRaised: selectedNcr.value.operations.carRaised || '',
            carNumber: selectedNcr.value.operations.carRaised === 'yes'
                ? selectedNcr.value.operations.carNumber || ''
                : '',
            followUpRequired: selectedNcr.value.operations.followUpRequired || '',
            followUpType: selectedNcr.value.operations.followUpRequired === 'yes'
                ? selectedNcr.value.operations.followUpType || ''
                : '',
            expectedDate: selectedNcr.value.operations.followUpRequired === 'yes'
                ? selectedNcr.value.operations.expectedDate || ''
                : '',
            operationsManagerName: selectedNcr.value.operations.operationsManagerName || '',
            operationsManagerDate: selectedNcr.value.operations.operationsManagerDate || today
        });
    }
    clearErrors();
    toast.info('Purchasing review changes cleared.');
}
</script>

<template>
    <main>
        <div class="row justify-content-center">
            <div class="col-12">
                <section class="p-4 p-md-5">
                    <div>
                        <header class="form-header mb-4">
                            <div class="header-content">
                                <span class="header-extra">QUALITY MANAGEMENT NCR</span>
                                <h1 class="h2 mb-2">Purchasing / Operations Review</h1>
                                <p class="text-secondary mb-0">
                                    Record the purchasing decision, corrective action, and follow-up plan.
                                </p>
                            </div>
                            <EmployeeSessionHeader />
                        </header>

                        <!-- NCR workflow progress -->
                        <NCRWorkflow
                            v-if="selectedNcr"
                            :stage="selectedNcr.stage"
                            :engineering-required="
                                selectedNcr.qualityInspector?.engineeringRequired
                                ?? selectedNcr.engineeringRequired
                            "
                        />
                        <DemoDataControls
                            v-if="isDemoRecord && canEditReview"
                            class="mb-4"
                            v-model:include-validation-errors="includeValidationErrors"
                            @load="loadOperationsDemo"
                        />
                        
                        <!-- View Details button for the selected NCR -->
                        <div class="d-flex justify-content-end mb-4">
                            <RouterLink
                                v-if="selectedNcr"
                                :to="{ name: 'details', query: { id: selectedNcr.id } }"
                                class="btn btn-primary ncr-btn"
                            >
                                <i class="fas fa-eye" aria-hidden="true"></i>
                                View Details
                            </RouterLink>
                        </div>
                        <p class="required-note">
                            <span class="required">*</span> Required field
                        </p>
                        <!-- Read-only summary of the selected NCR -->
                        <NCRSummary
                            v-if="selectedNcr"
                            :key="selectedNcr.id"
                            :ncr="selectedNcr"
                        />

                        <form novalidate @submit.prevent="openSubmitConfirmation">    
                            <template v-if="canEditReview">
                            
                                <legend class="ncr-section-heading">
                                    <i class="fas fa-shopping-cart" aria-hidden="true"></i>
                                    Purchasing's Preliminary Decision
                                </legend>
                                <label for="purchasingDecision" class="form-label">
                                    Purchasing Decision <span class="required">*</span>
                                </label>
                                <select
                                    id="purchasingDecision"
                                    v-model="purchasingReview.purchasingDecision"
                                    class="form-select"
                                    :class="{ 'is-invalid': errors.purchasingDecision }"
                                >
                                    <option value="">Select a purchasing decision</option>
                                    <option value="return-rework">Return to Supplier for Rework</option>
                                    <option value="return-replacement">Return to Supplier for Replacement</option>
                                    <option value="rework-in-house">Rework In-House</option>
                                    <option value="scrap-in-house">Scrap In-House</option>
                                    <option value="defer-engineering">Defer for HBC Engineering Review</option>
                                </select>
                                <small v-if="errors.purchasingDecision" class="text-danger d-block mt-2">
                                    {{ errors.purchasingDecision }}
                                </small>
                         

                           
                                <legend class="ncr-section-heading">
                                    <i class="fas fa-clipboard-list" aria-hidden="true"></i>
                                    Corrective Action
                                </legend>
                                <fieldset>
                                    <legend class="form-label fs-6">
                                        Was a CAR raised? <span class="required">*</span>
                                    </legend>
                                    <div id="carRaised" class="d-flex gap-4">
                                        <div class="form-check">
                                            <input id="carRaisedYes" v-model="purchasingReview.carRaised" class="form-check-input" type="radio" name="carRaised" value="yes">
                                            <label for="carRaisedYes" class="form-check-label">Yes</label>
                                        </div>
                                        <div class="form-check">
                                            <input id="carRaisedNo" v-model="purchasingReview.carRaised" class="form-check-input" type="radio" name="carRaised" value="no">
                                            <label for="carRaisedNo" class="form-check-label">No</label>
                                        </div>
                                    </div>
                                    <small v-if="errors.carRaised" class="text-danger d-block mt-2">{{ errors.carRaised }}</small>
                                </fieldset>

                                <div class="mt-3">
                                    <label for="carNumber" class="form-label">
                                        CAR Number
                                        <span v-if="purchasingReview.carRaised === 'yes'" class="required">*</span>
                                        <span v-else class="optional">(Required when CAR is raised)</span>
                                    </label>
                                    <input
                                        id="carNumber"
                                        v-model="purchasingReview.carNumber"
                                        type="text"
                                        class="form-control"
                                        :readonly="purchasingReview.carRaised !== 'yes'"
                                        :class="purchasingReview.carRaised === 'yes' ? '' : 'bg-light'"
                                        placeholder="Enter CAR number"
                                    >
                                    <small v-if="errors.carNumber" class="text-danger d-block mt-2">{{ errors.carNumber }}</small>
                                </div>
                          

                         
                                <legend class="ncr-section-heading">
                                    <i class="fas fa-calendar-check" aria-hidden="true"></i>
                                    Follow-up Requirements
                                </legend>
                                <fieldset>
                                    <legend class="form-label fs-6">
                                        Follow-Up Required? <span class="required">*</span>
                                    </legend>
                                    <div id="followUpRequired" class="d-flex gap-4">
                                        <div class="form-check">
                                            <input id="followUpYes" v-model="purchasingReview.followUpRequired" class="form-check-input" type="radio" name="followUpRequired" value="yes">
                                            <label for="followUpYes" class="form-check-label">Yes</label>
                                        </div>
                                        <div class="form-check">
                                            <input id="followUpNo" v-model="purchasingReview.followUpRequired" class="form-check-input" type="radio" name="followUpRequired" value="no">
                                            <label for="followUpNo" class="form-check-label">No</label>
                                        </div>
                                    </div>
                                    <small v-if="errors.followUpRequired" class="text-danger d-block mt-2">{{ errors.followUpRequired }}</small>
                                </fieldset>

                                <div class="row g-3 mt-2">
                                    <div class="col-12 col-md-7">
                                        <label for="followUpType" class="form-label">
                                            Follow-Up Type
                                            <span v-if="purchasingReview.followUpRequired === 'yes'" class="required">*</span>
                                            <span v-else class="optional">(Required when follow-up is needed)</span>
                                        </label>
                                        <input
                                            id="followUpType"
                                            v-model="purchasingReview.followUpType"
                                            type="text"
                                            class="form-control"
                                            :readonly="purchasingReview.followUpRequired !== 'yes'"
                                            :class="purchasingReview.followUpRequired === 'yes' ? '' : 'bg-light'"
                                            placeholder="Describe the required follow-up"
                                        >
                                        <small v-if="errors.followUpType" class="text-danger d-block mt-2">{{ errors.followUpType }}</small>
                                    </div>
                                    <div class="col-12 col-md-5">
                                        <label for="expectedDate" class="form-label">
                                            Expected Date
                                            <span v-if="purchasingReview.followUpRequired === 'yes'" class="required">*</span>
                                            <span v-else class="optional">(Required when follow-up is needed)</span>
                                        </label>
                                        <input
                                            id="expectedDate"
                                            v-model="purchasingReview.expectedDate"
                                            type="date"
                                            class="form-control"
                                            :readonly="purchasingReview.followUpRequired !== 'yes'"
                                            :disabled="purchasingReview.followUpRequired !== 'yes'"
                                            :class="purchasingReview.followUpRequired === 'yes' ? '' : 'bg-light'"
                                        >
                                        <small v-if="errors.expectedDate" class="text-danger d-block mt-2">{{ errors.expectedDate }}</small>
                                    </div>
                                </div>
                            

                                <legend class="ncr-section-heading">
                                    <i class="fas fa-clipboard-check" aria-hidden="true"></i>
                                    Operations Approval
                                </legend>
                                <div class="row g-3">
                                    <div class="col-12 col-md-7">
                                        <label for="operationsManagerName" class="form-label">
                                            Operations Manager Name <span class="required">*</span>
                                        </label>
                                        <input
                                            id="operationsManagerName"
                                            v-model="purchasingReview.operationsManagerName"
                                            type="text"
                                            class="form-control"
                                            placeholder="Enter Operations Manager name"
                                        >
                                        <small v-if="errors.operationsManagerName" class="text-danger d-block mt-2">{{ errors.operationsManagerName }}</small>
                                    </div>
                                    <div class="col-12 col-md-5">
                                        <label for="operationsManagerDate" class="form-label">
                                            Date <span class="required">*</span>
                                        </label>
                                        <input
                                            id="operationsManagerDate"
                                            v-model="purchasingReview.operationsManagerDate"
                                            type="date"
                                            class="form-control"
                                        >
                                        <small v-if="errors.operationsManagerDate" class="text-danger d-block mt-2">{{ errors.operationsManagerDate }}</small>
                                    </div>
                                    <!-- Operations review confirmation -->
                                    <NCRReviewConfirmation
                                        v-model="reviewConfirmed"
                                        v-model:allow-contact="allowContact"
                                        :error="confirmationError"
                                        message="An email notification will be sent to the Quality department for final review upon submission."
                                        @update:model-value="confirmationError = ''"
                                    />
                                </div>
                         
                          
                        <!-- ACTION BUTTONS - Shared NCR button styles and icons -->
                        <div class="ncr-form-actions">

                            <button
                                type="button"
                                class="btn btn-outline-secondary ncr-btn me-md-auto"
                                @click="cancelReview"
                            >
                                <i class="fas fa-times" aria-hidden="true"></i>
                                Cancel
                            </button>

                            <button
                                type="button"
                                class="btn ncr-btn ncr-btn-secondary"
                                @click="saveReview(true)"
                            >
                                <i class="fas fa-save" aria-hidden="true"></i>
                                Save as Draft
                            </button>

                            <button
                                type="submit"
                                class="btn btn-primary ncr-btn"
                            >
                                <i class="fas fa-paper-plane" aria-hidden="true"></i>
                                Submit
                            </button>
                        </div>
                            </template>
                            <p v-else-if="selectedNcr" class="alert alert-info" role="status">
                                Purchasing review fields are available only during Operations Review.
                                This NCR is at the {{ selectedNcr.stage }} stage.
                            </p>
                        </form>
                    </div>
                </section>
            </div>
        </div>  
    
        <!-- Shared Purchasing / Operations submission confirmation -->
        <NCRConfirmation
            :open="showSubmitConfirmation"
            title="Confirm Operations Submission"
            question="Are you sure you want to submit this Purchasing / Operations review?"
            :ncr-number="selectedNcr?.ncrNumber"
            :current-stage="selectedNcr?.stage || 'Operations Review'"
            next-stage="Final Review"
            message="The Purchasing review will be saved, and the NCR will be forwarded to the Quality Inspector. An email notification will be sent for final review and closure."
            @cancel="showSubmitConfirmation = false"
            @confirm="confirmOperationsSubmission"
        />
    </main>  
</template>
