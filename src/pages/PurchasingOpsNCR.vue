<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'vue-toastification';
import axios from 'axios';
import { DEMO_NCR_ID, loadDemoDataset } from '../functions/demoData.js';
import DemoDataControls from '../components/DemoDataControls.vue';

const toast = useToast();
const route = useRoute();
const router = useRouter();

const errors = reactive({});
const ncrForms = ref([]);
const selectedNcrId = ref('');
const today = new Date().toLocaleDateString('en-CA');
const includeValidationErrors = ref(false);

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
            `${isDraft ? 'Purchasing progress' : 'Purchasing review'} for ${selectedNcr.value.ncrNumber} was saved.`
        );
        if (isDraft) {
            await getNcrForms();
        } else {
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
                        </header>

                        <DemoDataControls
                            v-if="isDemoRecord && canEditReview"
                            class="mb-4"
                            v-model:include-validation-errors="includeValidationErrors"
                            @load="loadOperationsDemo"
                        />

                        <p class="required-note">
                            <span class="required">*</span> Required field
                        </p>

                        <form novalidate @submit.prevent>
                            <fieldset class="form-section">
                                <legend class="section-title">NCR Information</legend>
                                <div class="row g-3">
                                    <div class="col-12 col-md-9">
                                        <input
                                            id="selectedNcrId"
                                            class="form-control"
                                            type="text"
                                            :value="`${selectedNcr?.ncrNumber || ''}${selectedNcr ? ' - ' + (selectedNcr.qualityInspector?.supplier || 'Unknown supplier') : ''}`"
                                            readonly
                                        >
                                        <small v-if="!selectedNcr" class="text-secondary d-block mt-2">
                                            Open this page using Create Ops or Edit Ops from the NCR Log.
                                        </small>
                                        <small v-if="errors.selectedNcrId" class="text-danger d-block mt-2">
                                            {{ errors.selectedNcrId }}
                                        </small>
                                    </div>
                                    <div v-if="selectedNcr" class="col-12 col-md-3 d-flex align-items-end justify-content-md-end">
                                        <span class="badge rounded-pill" :class="selectedNcr.status === 'Active' ? 'bg-success' : 'bg-secondary'">
                                            {{ selectedNcr.status }}
                                        </span>
                                    </div>

                                </div>
                            </fieldset>

                            <template v-if="canEditReview">
                            <fieldset class="form-section">
                                <legend class="section-title">Purchasing's Preliminary Decision</legend>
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
                            </fieldset>

                            <fieldset class="form-section">
                                <legend class="section-title">Corrective Action Report (CAR)</legend>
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
                            </fieldset>

                            <fieldset class="form-section">
                                <legend class="section-title">Follow-Up</legend>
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
                            </fieldset>

                            <fieldset class="form-section">
                                <legend class="section-title">Operations Manager</legend>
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
                                </div>
                            </fieldset>

                            <div class="action-buttons d-flex flex-wrap gap-3 mt-4">
                                <button type="button" class="btn btn-primary" @click="saveReview(false)">
                                    Submit Review
                                </button>
                                <button type="button" class="btn btn-secondary" @click="cancelReview">
                                    Cancel
                                </button>
                                <button type="button" class="btn btn-secondary" @click="saveReview(true)">
                                    Save as Draft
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
    </main>
</template>
