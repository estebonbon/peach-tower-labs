<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';
import { useToast } from 'vue-toastification';
import NCRConfirmation from '../components/NCRConfirmation.vue';
import { viewNCRReport } from '../functions/viewNCRReport.js';
import NCRWorkflow from '../components/NCRWorkflow.vue';
import NCRSummary from '../components/NCRSummary.vue';
import DemoDataControls from '../components/DemoDataControls.vue';
import { DEMO_NCR_ID, loadDemoDataset } from '../functions/demoData.js';
import NCRReviewConfirmation from '../components/NCRReviewConfirmation.vue';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';
import { generateNcrNumber } from '../functions/generateNCRNum.js';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const ncr = ref(null);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
// Control the final review confirmation popup.
const showSubmitConfirmation = ref(false);
// Review confirmation and contact preference
const reviewConfirmed = ref(false);
const allowContact = ref(true);
const confirmationError = ref('');
const followUpNcr = ref(null);
let numberGenerationRequest = 0;
// Final Review demo controls
const includeValidationErrors = ref(false);
const isDemoRecord = computed(() =>
    String(ncr.value?.id) === DEMO_NCR_ID
);

const form = reactive({
    reinspectedAcceptable: '',
    newNcrNumber: '',
    inspectorName: '',
    inspectionDate: '',
    qualityDepartment: '',
    closureDate: ''
});

watch(() => form.reinspectedAcceptable, async acceptable => {
    const requestId = ++numberGenerationRequest;
    followUpNcr.value = null;
    form.newNcrNumber = '';
    error.value = '';

    if (acceptable !== 'no') {
        return;
    }

    try {
        const generated = await generateNcrNumber();
        if (requestId !== numberGenerationRequest) {
            return;
        }

        followUpNcr.value = generated;
        form.newNcrNumber = generated.ncrNumber;
    } catch (generationError) {
        if (requestId !== numberGenerationRequest) {
            return;
        }

        console.error('Failed to generate follow-up NCR number:', generationError);
        error.value = 'Could not generate a new NCR number. Please try again.';
    }
});

const recordUrl = computed(() =>
    'http://localhost:3000/ncrForms/' + encodeURIComponent(route.query.id)
);

//Reload the NCR when the selcted ID in the URL changes 
watch(() => route.query.id, async (id, previousId, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    ncr.value = null;
    loading.value = true;
    error.value = '';

    try {
        if (typeof id !== 'string' || !id.trim()) {
            error.value = 'Select an NCR from the log.';
            return;
        }

        const { data } = await axios.get(recordUrl.value, {
            signal: controller.signal
        });

        if (controller.signal.aborted) return;

        if (data.stage !== 'Final Review' || data.status === 'Closed') {
            error.value = 'This NCR is no longer awaiting final review.';
            return;
        }

        Object.keys(form).forEach(key => {
            form[key] = '';
        });

        ncr.value = data;
    } catch {
        if (!controller.signal.aborted) {
            error.value = 'Could not load the NCR.';
        }
    } finally {
        if (!controller.signal.aborted) {
            loading.value = false;
        }
    }
}, { immediate: true });

// Validate the final review before opening the confirmation popup.
function openSubmitConfirmation() {
    if (saving.value || !ncr.value) {
        return;
    }

    error.value = '';

    if (!form.inspectorName || !form.qualityDepartment) {
        error.value = 'Please complete the required fields.';
        return;
    }

    if (form.reinspectedAcceptable === 'no' &&
        (!form.newNcrNumber || !followUpNcr.value)) {
        error.value = 'Wait for a new NCR number to be generated before continuing.';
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

// Close the NCR after the user confirms.
async function confirmFinalSubmission() {
    await closeNcr();
    showSubmitConfirmation.value = false;
}

// Preview the complete NCR without saving or closing it.
function viewReport() {
    if (!ncr.value) return;

    // Include the current unsaved final review information.
    const reportData = {
        ...ncr.value,
        finalReview: {
            ...form,
            ncrClosed: false
        }
    };

    viewNCRReport(reportData, {
        viewLabel: 'Final Quality Review'
    });
}
// Load Final Review demo data with or without validation errors.
async function loadFinalReviewDemo() {
    try {
        const demo = await loadDemoDataset(
            'demo-FinalReview',
            includeValidationErrors.value
        );

        // Populate all form fields.
        Object.assign(form, {
            reinspectedAcceptable: demo.reinspectedAcceptable ?? '',
            newNcrNumber: demo.newNcrNumber ?? '',
            inspectorName: demo.inspectorName ?? '',
            inspectionDate: demo.inspectionDate ?? '',
            qualityDepartment: demo.qualityDepartment ?? '',
            closureDate: demo.closureDate ?? ''
        });

        // Leave accuracy unchecked when testing validation.
        reviewConfirmed.value = !includeValidationErrors.value;
        allowContact.value = true;

        // Clear previous validation errors.
        error.value = '';
        confirmationError.value = '';

        console.log('Include validation errors:', includeValidationErrors.value);
        console.log('Loaded demo:', demo);

    } catch (error) {
        console.error('Failed to load Final Review demo data:', error);
        toast.error('Could not load Final Review demo data.');
    }
}

//Save the final Quality review and mark the NCR closed so it can be archived
async function closeNcr() {
    if (saving.value || !ncr.value) return;

    error.value = '';

    if (!form.inspectorName || !form.qualityDepartment ||
        (form.reinspectedAcceptable === 'no' &&
            (!form.newNcrNumber || !followUpNcr.value))) {
        error.value = 'Enter the inspector, Quality Department sign-off, and new NCR number if required.';
        return;
    }

    const url = recordUrl.value;
    saving.value = true;
    let createdDemoFollowUp = false;

    try {
        //Check the NCR is waitiing for final review before closing it
        const { data } = await axios.get(url);

        if (data.stage !== 'Final Review' || data.status === 'Closed') {
            error.value = 'This NCR is no longer awaiting final review.';
            return;
        }

        if (form.reinspectedAcceptable === 'no' && isDemoRecord.value) {
            const followUpUrl = `http://localhost:3000/ncrForms/${encodeURIComponent(followUpNcr.value.id)}`;
            try {
                const { data: existingFollowUp } = await axios.get(followUpUrl);
                if (
                    existingFollowUp.ncrNumber !== followUpNcr.value.ncrNumber ||
                    existingFollowUp.demoFollowUpOf !== DEMO_NCR_ID
                ) {
                    throw new Error('The generated number is already assigned to another NCR.');
                }
            } catch (followUpError) {
                if (followUpError.response?.status !== 404) {
                    throw followUpError;
                }

                await axios.post('http://localhost:3000/ncrForms', {
                    id: followUpNcr.value.id,
                    ncrNumber: followUpNcr.value.ncrNumber,
                    dateCreated: new Date().toLocaleDateString('en-CA'),
                    employeeId: '',
                    supplier: '',
                    productId: '',
                    itemDescription: '',
                    processApplicable: '',
                    poOrProdNum: 'N/A',
                    salesOrderNumber: 'N/A',
                    previousNcrNumber: ncr.value.ncrNumber,
                    defectDescription: '',
                    quantityReceived: '',
                    quantityDefective: null,
                    itemMarkedNonconforming: '',
                    engineeringRequired: '',
                    status: 'Active',
                    stage: 'QI Review',
                    demoFollowUpOf: DEMO_NCR_ID,
                    qualityInspector: {
                        employeeId: '',
                        supplier: '',
                        productId: '',
                        itemDescription: '',
                        processApplicable: '',
                        poOrProdNum: 'N/A',
                        salesOrderNumber: 'N/A',
                        previousNcrNumber: ncr.value.ncrNumber,
                        defectDescription: '',
                        quantityReceived: '',
                        quantityDefective: null,
                        itemMarkedNonconforming: '',
                        engineeringRequired: ''
                    },
                    engineering: {},
                    operations: {}
                });
                createdDemoFollowUp = true;
            }
        }
        
        //Save the QI sign-off and close the NCR in the same update
        await axios.patch(url, {
            finalReview: {
                ...form,
                newNcrNumber: form.reinspectedAcceptable === 'no'
                    ? form.newNcrNumber
                    : '',
                ncrClosed: true
            },
            stage: 'Completed',
            status: 'Closed'
        });
        createdDemoFollowUp = false;

        toast.success('NCR closed successfully!');

        // Notify the relevant departments that the NCR is closed.
        toast.info(
            'An email notification will be sent to the All departments confirming NCR closure.'
        );

        if (form.reinspectedAcceptable === 'no') {
            await router.push({
                name: 'create',
                query: {
                    followUpId: followUpNcr.value.id,
                    followUpNumber: followUpNcr.value.ncrNumber,
                    previousNcrNumber: ncr.value.ncrNumber,
                    ...(isDemoRecord.value ? { demoFollowUp: DEMO_NCR_ID } : {})
                }
            });
            return;
        }

        await router.push({ name: 'ncr-log' });
    } catch (submissionError) {
        if (createdDemoFollowUp && followUpNcr.value) {
            try {
                await axios.delete(
                    `http://localhost:3000/ncrForms/${encodeURIComponent(followUpNcr.value.id)}`
                );
            } catch (rollbackError) {
                console.error('Failed to remove the unlinked demo follow-up NCR:', rollbackError);
            }
        }

        console.error('Could not complete final review:', submissionError);
        error.value = 'Could not close the NCR. Try again.';
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <main>
        <section class="p-4 p-md-5">
            <header class="form-header mb-4">
                <div class="header-content">
                    <span class="header-extra">QUALITY MANAGEMENT NCR</span>
                    <h1 class="h2 mb-2">Final Review</h1>
                    <p class="text-secondary mb-0">
                        Record the re-inspection result and complete the Quality sign-off.
                    </p>
                </div>
                <EmployeeSessionHeader />
            </header>
            <!-- NCR workflow progress -->
            <NCRWorkflow
                v-if="ncr"
                :stage="ncr.stage"
                :engineering-required="
                    ncr.qualityInspector?.engineeringRequired
                    ?? ncr.engineeringRequired
                "
            />
            <p v-if="loading" role="status">Loading NCR…</p>
            <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>

            <template v-if="ncr">
                <!-- Report and Details buttons -->
                <div v-if="ncr" class="d-flex justify-content-end flex-wrap gap-2 mb-4">

                    <button
                        type="button"
                        class="btn ncr-btn ncr-btn-secondary"
                        @click="viewReport"
                    >
                        <i class="fas fa-file-pdf" aria-hidden="true"></i>
                        View Report
                    </button>

                    <RouterLink
                        :to="{ name: 'details', query: { id: ncr.id } }"
                        class="btn btn-primary ncr-btn"
                    >
                        <i class="fas fa-eye" aria-hidden="true"></i>
                        View Details
                    </RouterLink>

                </div>
                <!-- Final Review demo controls -->
                <DemoDataControls
                    v-if="isDemoRecord"
                    class="mb-4"
                    v-model:include-validation-errors="includeValidationErrors"
                    @load="loadFinalReviewDemo"
                />
                <p class="required-note">
                    <span class="required">*</span> Required field
                </p>

                <!-- Read-only summary of the NCR awaiting closure -->
                <NCRSummary
                    v-if="ncr"
                    :key="ncr.id"
                    :ncr="ncr"
                />

                <form @submit.prevent="openSubmitConfirmation">
                    <fieldset class="form-section" :disabled="saving">
                        <legend class="ncr-section-heading">
                            <i class="fas fa-clipboard-check" aria-hidden="true"></i>
                            Re-inspection
                        </legend>

                        <div class="row g-3">
                            <div class="col-12 col-md-4">
                                <label for="reinspectedAcceptable" class="form-label">
                                    Re-Inspected Acceptable? <span class="required">*</span>
                                </label>
                                <select
                                    id="reinspectedAcceptable"
                                    v-model="form.reinspectedAcceptable"
                                    class="form-select"
                                    required
                                >
                                    <option value="" disabled>Select Yes or No</option>
                                    <option value="yes">Yes</option>
                                    <option value="no">No</option>
                                </select>
                            </div>

                            <!--Failed reinspection requires number of the follow-up NCR-->
                            <div v-if="form.reinspectedAcceptable === 'no'" class="col-12 col-md-6">
                                <label for="newNcrNumber" class="form-label">
                                    New NCR Number <span class="required">*</span>
                                </label>
                                <input
                                    id="newNcrNumber"
                                    v-model="form.newNcrNumber"
                                    class="form-control"
                                    readonly
                                    required
                                >
                            </div>

                                    <div class="col-12 col-md-4">
                                        <label for="inspectorName" class="form-label">
                                            Inspector's Name <span class="required">*</span>
                                        </label>
                                        <input
                                            id="inspectorName"
                                            v-model.trim="form.inspectorName"
                                            class="form-control"
                                            required
                                        >
                                    </div>
                                    <div class="col-12 col-md-4">
                                        <label for="inspectionDate" class="form-label">
                                            Inspection Date <span class="required">*</span>
                                        </label>
                                        <input
                                            id="inspectionDate"
                                            v-model="form.inspectionDate"
                                            type="date"
                                            class="form-control"
                                            required
                                        >
                                    </div>
                                </div>  
                    </fieldset>

                    <fieldset class="form-section" :disabled="saving">
                        <legend class="ncr-section-heading">
                            <i class="fas fa-check-circle" aria-hidden="true"></i>
                            Quality Closeout
                        </legend>

                        <div class="row g-3">
                            <div class="col-12 col-md-6">
                                <label for="qualityDepartment" class="form-label">
                                    Quality Department Sign-off <span class="required">*</span>
                                </label>
                                <input
                                    id="qualityDepartment"
                                    v-model.trim="form.qualityDepartment"
                                    class="form-control"
                                    required
                                >
                            </div>
                            <div class="col-12 col-md-6">
                                <label for="closureDate" class="form-label">
                                    Closure Date <span class="required">*</span>
                                </label>
                                <input
                                    id="closureDate"
                                    v-model="form.closureDate"
                                    type="date"
                                    class="form-control"
                                    required
                                >
                            </div>
                            <!-- Final review and closure confirmation -->
                            <NCRReviewConfirmation
                                v-model="reviewConfirmed"
                                v-model:allow-contact="allowContact"
                                :error="confirmationError"
                                confirmation-text="I confirm that I have reviewed the information, that this review is accurate, and that the NCR is ready for closure."
                                message="An email notification will be sent to all relevant departments confirming NCR closure."
                                @update:model-value="confirmationError = ''"
                            />
                        </div>
                    </fieldset>

                    
                <!-- ACTION BUTTONS - Shared NCR button styles and icons -->
                <div class="ncr-form-actions">

                    <RouterLink
                        :to="{ name: 'ncr-log' }"
                        class="btn btn-outline-secondary ncr-btn me-md-auto"
                    >
                        <i class="fas fa-arrow-left" aria-hidden="true"></i>
                        Back to NCR Log
                    </RouterLink>

                    <button
                        type="submit"
                        class="btn btn-success ncr-btn"
                        :disabled="saving"
                    >
                        <i
                            :class="saving ? 'fas fa-spinner fa-spin' : 'fas fa-check-circle'"
                            aria-hidden="true"
                        ></i>
                        {{ saving ? 'Closing…' : 'Close NCR' }}
                    </button>
                </div>

                </form>
            </template>

            <RouterLink
                v-else
                :to="{ name: 'ncr-log' }"
                class="btn btn-secondary mt-3"
            >
                Back to NCR Log
            </RouterLink>
        </section>
    </main>
    <!-- Shared final review confirmation popup -->
    <NCRConfirmation
        :open="showSubmitConfirmation"
        title="Confirm NCR Closure"
        question="Are you sure you want to close this NCR?"
        :ncr-number="ncr?.ncrNumber"
        current-stage="Final Review"
        next-stage="Completed"
        :message="form.reinspectedAcceptable === 'no'
            ? 'The final quality review will be saved, this NCR will be closed, and a new Quality NCR will be started with the generated number.'
            : 'The final quality review will be saved, and the NCR will be marked as Closed. The completed report will be available for viewing and archiving.'"
        confirm-text="Close NCR"
        icon="fas fa-check-circle text-success"
        :busy="saving"
        :show-report="true"
        @view-report="viewReport"
        @cancel="showSubmitConfirmation = false"
        @confirm="confirmFinalSubmission"
    />
</template>
<style scoped>
/* Remove fieldset borders while preserving accessibility */
fieldset {
    border: none;
    padding: 0;
    margin: 0;
    min-width: 0;
}
</style>