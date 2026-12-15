<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useToast } from 'vue-toastification';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';
import { DEMO_NCR_ID, loadDemoDataset } from '../functions/demoData.js';
import DemoDataControls from '../components/DemoDataControls.vue';
import NCRConfirmation from '../components/NCRConfirmation.vue'; // Confirmation popup component for all NCR pages
import NCRWorkflow from '../components/NCRWorkflow.vue';
import NCRSummary from '../components/NCRSummary.vue';
import NCRReviewConfirmation from '../components/NCRReviewConfirmation.vue';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';

const toast = useToast();
const route = useRoute();
const router = useRouter();

const errors = reactive({});
const ncrForms = ref([]);
const employees = ref([]);
const selectedNcrId = ref('');
const ncrSearch = ref('');
const today = new Date().toLocaleDateString('en-CA');
const showSubmitConfirmation = ref(false);
const includeValidationErrors = ref(false);
// Review confirmation and contact preference
const reviewConfirmed = ref(false);
const allowContact = ref(true);
const confirmationError = ref('');

const ncr = reactive({
    id: '',
    ncrNumber: '',
    dateCreated: '',
    status: '',
    stage: '',
    qualityInspector: {},
    engineering: {},
    operations: {}
});

const engineeringReview = reactive({
    engineeringDisposition: '',
    customerNotificationRequired: '',
    customerMessage: '',
    dispositionInstructions: '',
    drawingUpdateRequired: '',
    originalRevisionNumber: '',
    updatedRevisionNumber: '',
    revisionDate: '',
    engineerId: '',
    engineeringApproval: '',
    engineeringDate: today,
    engineeringConfirmed: false,
    notifyPurchasing: false
});

onMounted(() => {
    getNcrForms();
    getEmployees();
});

async function getNcrForms() {
    try {
        const response = await axios.get(
            'http://localhost:3000/ncrForms'
        );

        ncrForms.value = response.data;

        const requestedNcrId = typeof route.query.id === 'string'
            ? route.query.id
            : '';

        if (requestedNcrId) {
            const requestedNcr = ncrForms.value.find(
                ncr => String(ncr.id) === requestedNcrId
            );

            if (
                requestedNcr?.stage === 'Engineering Review' ||
                requestedNcr?.stage === 'Engineering Draft'
            ) {
                selectedNcrId.value = requestedNcrId;}
            // } else if (requestedNcr) {
            //     toast.error('Engineering can only be started for eligible NCRs.');
            // } else {
            //     toast.error('The selected NCR could not be found.');
            // }
        }
    } catch (error) {
        console.error(error);
        toast.error('Could not load NCR records.');
    }
}

async function getEmployees() {
    try {
        const response = await axios.get(
            'http://localhost:3000/employees'
        );

        employees.value = response.data;
    } catch (error) {
        console.error(error);
        toast.error('Could not load employee records.');
    }
}

const selectedNcr = computed(() => {
    return ncrForms.value.find(
        ncr => String(ncr.id) === String(selectedNcrId.value)
    );
});

const isDemoRecord = computed(() => String(selectedNcr.value?.id) === DEMO_NCR_ID);

async function loadEngineeringDemo() {
    try {
        const demo = await loadDemoDataset(
            'demo-Engineering',
            includeValidationErrors.value
        );
        Object.assign(engineeringReview, demo);
        clearErrors();
        // Automatically check the demo confirmations.
        reviewConfirmed.value = true;
        allowContact.value = true;
confirmationError.value = '';
    } catch (error) {
        console.error('Failed to load Engineering demo data:', error);
        toast.error('Could not load Engineering demo data.');
    }
}

// const engineeringNcrs = computed(() => ncrForms.value.filter(
//     record => record.stage === 'Start Engineering' || record.stage === 'Engineering Started'
// ));

// Search filter 
const engineeringNcrs = computed(() => {
    const searchTerm = ncrSearch.value.trim().toLowerCase();

    return ncrForms.value.filter(record => {
        const eligibleStage =
            record.stage === 'Engineering Review' ||
            record.stage === 'Engineering Draft';

        const ncrNumber = String(record.ncrNumber || '').toLowerCase();
        const supplier = String(
            record.qualityInspector?.supplier || ''
        ).toLowerCase();

        const matchesSearch =
            !searchTerm ||
            ncrNumber.includes(searchTerm) ||
            supplier.includes(searchTerm);

        return eligibleStage && matchesSearch;
    });
});

function selectNcr(record) {
    selectedNcrId.value = record.id;
    ncrSearch.value = `${record.ncrNumber} - ${record.qualityInspector?.supplier || 'Unknown supplier'}`;
}

function changeNcrSelection() {
    selectedNcrId.value = '';
    ncrSearch.value = '';
    clearErrors();
}

watch(selectedNcr, (selectedRecord) => {
    if (!selectedRecord) {
        return;
    }

    Object.assign(ncr, selectedRecord);
    ncr.engineering = { ...(selectedRecord.engineering || {}) };

    const savedReview =
        selectedRecord.engineeringReview ||
        selectedRecord.engineering ||
        {};

    Object.assign(engineeringReview, {
        engineeringDisposition: savedReview.engineeringDisposition || '',
        customerNotificationRequired: savedReview.customerNotificationRequired || '',
        customerMessage: savedReview.customerMessage === 'N/A'
            ? ''
            : savedReview.customerMessage || '',
        dispositionInstructions: savedReview.dispositionInstructions === 'N/A'
            ? ''
            : savedReview.dispositionInstructions || '',
        drawingUpdateRequired: savedReview.drawingUpdateRequired || '',
        originalRevisionNumber: savedReview.originalRevisionNumber === 'N/A'
            ? ''
            : savedReview.originalRevisionNumber || '',
        updatedRevisionNumber: savedReview.updatedRevisionNumber === 'N/A'
            ? ''
            : savedReview.updatedRevisionNumber || '',
        revisionDate: savedReview.revisionDate === 'N/A'
            ? ''
            : savedReview.revisionDate || '',
        engineerId: savedReview.engineerId || '',
        engineeringApproval: savedReview.engineeringApproval || '',
        engineeringDate: savedReview.engineeringDate || today,
        engineeringConfirmed: savedReview.engineeringConfirmed || false,
        notifyPurchasing: savedReview.notifyPurchasing || false
    });
});

const repairOrReworkSelected = computed(() => {
    return (
        engineeringReview.engineeringDisposition === 'repair' ||
        engineeringReview.engineeringDisposition === 'rework'
    );
});

const customerNotificationSelected = computed(() => {
    return (
        engineeringReview.customerNotificationRequired === 'yes'
    );
});

const drawingUpdateSelected = computed(() => {
    return engineeringReview.drawingUpdateRequired === 'yes';
});

function clearErrors() {
    Object.keys(errors).forEach(key => {
        delete errors[key];
    });
}

function validateEngineeringReview() {
    clearErrors();

    if (!selectedNcrId.value) {
        errors.selectedNcrId = 'Select an NCR to review.';
    }

    if (!engineeringReview.engineeringDisposition) {
        errors.engineeringDisposition =
            'Select an engineering disposition.';
    }

    if (!engineeringReview.customerNotificationRequired) {
        errors.customerNotificationRequired =
            'Select whether the customer requires notification.';
    }

    if (
        customerNotificationSelected.value &&
        !engineeringReview.customerMessage.trim()
    ) {
        errors.customerMessage =
            'Enter the message that will be sent to the customer.';
    }

    if (
        repairOrReworkSelected.value &&
        !engineeringReview.dispositionInstructions.trim()
    ) {
        errors.dispositionInstructions =
            'Enter the repair or rework instructions.';
    }

    if (!engineeringReview.drawingUpdateRequired) {
        errors.drawingUpdateRequired =
            'Select whether the drawing requires updating.';
    }

    if (drawingUpdateSelected.value) {
        if (!engineeringReview.originalRevisionNumber.trim()) {
            errors.originalRevisionNumber =
                'Enter the original revision number.';
        }

        if (!engineeringReview.updatedRevisionNumber.trim()) {
            errors.updatedRevisionNumber =
                'Enter the updated revision number.';
        }

        if (!engineeringReview.revisionDate) {
            errors.revisionDate = 'Select the revision date.';
        }
    }

    if (!engineeringReview.engineeringApproval.trim()) {
        errors.engineeringApproval =
            'Enter the engineering approval or signature.';
    }

    if (!engineeringReview.engineeringDate) {
        errors.engineeringDate =
            'Select the engineering date.';
    }

    if (!engineeringReview.engineeringConfirmed) {
        errors.engineeringConfirmed =
            'Please confirm the engineering review.';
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
        input.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });

        input.focus({
            preventScroll: true
        });
    }
}

function openSubmitConfirmation() {
    if (!validateEngineeringReview()) {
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

async function confirmEngineeringSubmission() {
    showSubmitConfirmation.value = false;

    await saveEngineeringReview(false);
}
async function saveEngineeringReview(isDraft = false) {
    if (!isDraft && !validateEngineeringReview()) {
        toast.error('Please correct the required fields.');
        focusFirstError();
        return;
    }

    if (isDraft) {
        clearErrors();
    }

    try {
        const reviewInformation = {
            ...engineeringReview,
            customerMessage:
                engineeringReview.customerMessage.trim() || 'N/A',
            dispositionInstructions:
                engineeringReview.dispositionInstructions.trim() || 'N/A',
            originalRevisionNumber:
                engineeringReview.originalRevisionNumber.trim() || 'N/A',
            updatedRevisionNumber:
                engineeringReview.updatedRevisionNumber.trim() || 'N/A',
            revisionDate:
                engineeringReview.revisionDate || 'N/A'
        };

        const updatedNcr = {
            id: ncr.id,
            ncrNumber: ncr.ncrNumber,
            dateCreated: ncr.dateCreated,
            qualityInspector: { ...ncr.qualityInspector },
            engineering: reviewInformation,
            operations: { ...ncr.operations },
            stage: isDraft ? 'Engineering Review' : 'Operations Review',
            status: engineeringReview.engineeringDisposition === 'scrap'
                ? 'Closed'
                : 'Active'
        };

        await axios.patch(
            `http://localhost:3000/ncrForms/${selectedNcrId.value}`,
            updatedNcr
        );

        toast.success(
            isDraft
                ? 'Engineering review saved as draft!'
                : 'Engineering review submitted successfully!'
        );

        if (isDraft) {
            resetEngineeringReview();
            await getNcrForms();
        } else {
            // Notify Purchasing / Operations after submission.
            toast.info(
                'An email notification will be sent to the Purchasing Department for review.'
            );

            await router.push({ name: 'ncr-log' });
        }
    } catch (error) {
        console.error(error);
        toast.error('Failed to save the engineering review.');
    }
}

function resetEngineeringReview() {
    // selectedNcrId.value = '';

    Object.assign(engineeringReview, {
        engineeringDisposition: '',
        customerNotificationRequired: '',
        customerMessage: '',
        dispositionInstructions: '',
        drawingUpdateRequired: '',
        originalRevisionNumber: '',
        updatedRevisionNumber: '',
        revisionDate: '',
        engineerId: '',
        engineeringApproval: '',
        engineeringDate: today,
        engineeringConfirmed: false,
        notifyPurchasing: false
    });

    clearErrors();
}

function cancelReview() {
    resetEngineeringReview();
    toast.info('Engineering review cleared.');
}
</script>

<template>
    <main>
        <div class="row justify-content-center">
            <div class="col-12">

                <section class="p-4 p-md-5">
                    <div>

                        <!-- HEADER -->
                        <header class="form-header mb-4">
                            <div class="header-content">
                                <span class="header-extra">
                                    QUALITY MANAGEMENT NCR
                                </span>

                                <h1 class="h2 mb-2">
                                    Engineering Review
                                </h1>

                                <p class="text-secondary mb-0">
                                    Review the selected NCR and record the
                                    engineering disposition, drawing revisions,
                                    and approval information.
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
                            v-if="isDemoRecord"
                            class="mb-4"
                            v-model:include-validation-errors="includeValidationErrors"
                            @load="loadEngineeringDemo"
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
                            <span class="required">*</span>
                            Required field
                        </p>

                        <!-- Read-only summary of the selected NCR -->
                        <NCRSummary
                            v-if="selectedNcr"
                            :key="selectedNcr.id"
                            :ncr="selectedNcr"
                        />

                        <form
                            id="engineering-form"
                            novalidate
                        >
                            <!-- ENGINEERING DISPOSITION -->
                            
                                <legend class="ncr-section-heading">
                                    <i class="fas fa-cogs" aria-hidden="true"></i>
                                    Review by CF Engineering
                                </legend>

                                <fieldset>
                                    <legend class="form-label fs-6">
                                        Engineering Disposition
                                        <span class="required">*</span>
                                    </legend>

                                    <div
                                        id="engineeringDisposition"
                                        class="d-flex flex-column
                                               flex-lg-row gap-4"
                                    >
                                        <div class="form-check">
                                            <input
                                                id="useAsIs"
                                                v-model="
                                                    engineeringReview
                                                        .engineeringDisposition
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="engineeringDisposition"
                                                value="use-as-is"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="useAsIs"
                                            >
                                                Use As Is
                                            </label>
                                        </div>

                                        <div class="form-check">
                                            <input
                                                id="repair"
                                                v-model="
                                                    engineeringReview
                                                        .engineeringDisposition
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="engineeringDisposition"
                                                value="repair"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="repair"
                                            >
                                                Repair
                                            </label>
                                        </div>

                                        <div class="form-check">
                                            <input
                                                id="rework"
                                                v-model="
                                                    engineeringReview
                                                        .engineeringDisposition
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="engineeringDisposition"
                                                value="rework"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="rework"
                                            >
                                                Rework
                                            </label>
                                        </div>

                                        <div class="form-check">
                                            <input
                                                id="scrap"
                                                v-model="
                                                    engineeringReview
                                                        .engineeringDisposition
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="engineeringDisposition"
                                                value="scrap"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="scrap"
                                            >
                                                Scrap
                                            </label>
                                        </div>
                                    </div>

                                    <small
                                        v-if="
                                            errors.engineeringDisposition
                                        "
                                        class="text-danger d-block mt-2"
                                    >
                                        {{
                                            errors.engineeringDisposition
                                        }}
                                    </small>
                                

                                <fieldset class="form-section hidden-card" v-if="repairOrReworkSelected">
                                <!-- <legend class="section-title">
                                    Disposition
                                </legend> -->

                                <label
                                    for="dispositionInstructions"
                                    class="form-label"
                                >
                                    Sequence of Work Steps

                                    <span
                                        v-if="repairOrReworkSelected"
                                        class="required"
                                    >
                                        *
                                    </span>

                                    <span
                                        v-else
                                        class="optional"
                                    >
                                        (Required for Repair or Rework)
                                    </span>
                                </label>

                                <textarea
                                    id="dispositionInstructions"
                                    v-model="
                                        engineeringReview
                                            .dispositionInstructions
                                    "
                                    class="form-control"
                                    name="dispositionInstructions"
                                    rows="7"
                                    placeholder="Enter the required repair or reworksteps"
                                    :aria-invalid="
                                        Boolean(
                                            errors.dispositionInstructions
                                        )
                                    "
                                ></textarea>

                                <small
                                    v-if="
                                        errors.dispositionInstructions
                                    "
                                    class="text-danger"
                                >
                                    {{
                                        errors.dispositionInstructions
                                    }}
                                </small>
                            </fieldset>
                        </fieldset>
                            
                            

                            <!-- CUSTOMER NOTIFICATION -->
                            
                                <legend class="ncr-section-heading">
                                    <i class="fas fa-bell" aria-hidden="true"></i>
                                    Customer Notification
                                </legend>

                                <fieldset>
                                    <legend class="form-label fs-6">
                                        Does the customer require notification
                                        of the NCR?
                                        <span class="required">*</span>
                                    </legend>

                                    <div
                                        id="customerNotificationRequired"
                                        class="d-flex gap-4"
                                    >
                                        <div class="form-check">
                                            <input
                                                id="customerNotificationYes"
                                                v-model="
                                                    engineeringReview
                                                        .customerNotificationRequired
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="
                                                    customerNotificationRequired
                                                "
                                                value="yes"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="
                                                    customerNotificationYes
                                                "
                                            >
                                                Yes
                                            </label>
                                        </div>

                                        <div class="form-check">
                                            <input
                                                id="customerNotificationNo"
                                                v-model="
                                                    engineeringReview
                                                        .customerNotificationRequired
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="
                                                    customerNotificationRequired
                                                "
                                                value="no"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="
                                                    customerNotificationNo
                                                "
                                            >
                                                No
                                            </label>
                                        </div>
                                    </div>

                                    <small
                                        v-if="
                                            errors
                                                .customerNotificationRequired
                                        "
                                        class="text-danger d-block mt-2"
                                    >
                                        {{
                                            errors
                                                .customerNotificationRequired
                                        }}
                                    </small>
                                </fieldset>

                                <div
                                    v-if="customerNotificationSelected"
                                    class="mt-3 hidden-card"
                                >
                                    <label
                                        for="customerMessage"
                                        class="form-label"
                                    >
                                        Message to Customer
                                        <span class="required">*</span>
                                    </label>

                                    <textarea
                                        id="customerMessage"
                                        v-model="
                                            engineeringReview.customerMessage
                                        "
                                        class="form-control"
                                        name="customerMessage"
                                        rows="4"
                                        placeholder="Detail the NCR issues for the customer"
                                        :aria-invalid="
                                            Boolean(errors.customerMessage)
                                        "
                                    ></textarea>

                                    <small
                                        v-if="errors.customerMessage"
                                        class="text-danger"
                                    >
                                        {{ errors.customerMessage }}
                                    </small>
                                </div>
                            

                            <!-- DRAWING REVISION -->
                            
                                <legend class="ncr-section-heading">
                                    <i class="fas fa-drafting-compass" aria-hidden="true"></i>
                                    Drawing Revision
                                </legend>

                                <fieldset>
                                    <legend class="form-label fs-6">
                                        Does the drawing require updating?
                                        <span class="required">*</span>
                                    </legend>

                                    <div
                                        id="drawingUpdateRequired"
                                        class="d-flex gap-4"
                                    >
                                        <div class="form-check">
                                            <input
                                                id="drawingUpdateYes"
                                                v-model="
                                                    engineeringReview
                                                        .drawingUpdateRequired
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="drawingUpdateRequired"
                                                value="yes"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="drawingUpdateYes"
                                            >
                                                Yes
                                            </label>
                                        </div>

                                        <div class="form-check">
                                            <input
                                                id="drawingUpdateNo"
                                                v-model="
                                                    engineeringReview
                                                        .drawingUpdateRequired
                                                "
                                                class="form-check-input"
                                                type="radio"
                                                name="drawingUpdateRequired"
                                                value="no"
                                                required
                                            >

                                            <label
                                                class="form-check-label"
                                                for="drawingUpdateNo"
                                            >
                                                No
                                            </label>
                                        </div>
                                    </div>

                                    <small
                                        v-if="errors.drawingUpdateRequired"
                                        class="text-danger d-block mt-2"
                                    >
                                        {{
                                            errors.drawingUpdateRequired
                                        }}
                                    </small>
                                

                                <div
                                    v-if="drawingUpdateSelected"
                                    class="row g-3 mt-2"
                                >
                                    <div class="col-12 col-md-4">
                                        <label
                                            for="originalRevisionNumber"
                                            class="form-label"
                                        >
                                            Original Revision Number
                                            <span class="required">*</span>
                                        </label>

                                        <input
                                            id="originalRevisionNumber"
                                            v-model="
                                                engineeringReview
                                                    .originalRevisionNumber
                                            "
                                            type="text"
                                            class="form-control"
                                            name="originalRevisionNumber"
                                            placeholder="Example: Rev. A"
                                            :aria-invalid="
                                                Boolean(
                                                    errors
                                                        .originalRevisionNumber
                                                )
                                            "
                                        >

                                        <small
                                            v-if="
                                                errors
                                                    .originalRevisionNumber
                                            "
                                            class="text-danger"
                                        >
                                            {{
                                                errors
                                                    .originalRevisionNumber
                                            }}
                                        </small>
                                    </div>

                                    <div class="col-12 col-md-4">
                                        <label
                                            for="updatedRevisionNumber"
                                            class="form-label"
                                        >
                                            Updated Revision Number
                                            <span class="required">*</span>
                                        </label>

                                        <input
                                            id="updatedRevisionNumber"
                                            v-model="
                                                engineeringReview
                                                    .updatedRevisionNumber
                                            "
                                            type="text"
                                            class="form-control"
                                            name="updatedRevisionNumber"
                                            placeholder="Example: Rev. B"
                                            :aria-invalid="
                                                Boolean(
                                                    errors
                                                        .updatedRevisionNumber
                                                )
                                            "
                                        >

                                        <small
                                            v-if="
                                                errors
                                                    .updatedRevisionNumber
                                            "
                                            class="text-danger"
                                        >
                                            {{
                                                errors
                                                    .updatedRevisionNumber
                                            }}
                                        </small>
                                    </div>

                                    <div class="col-12 col-md-4">
                                        <label
                                            for="revisionDate"
                                            class="form-label"
                                        >
                                            Revision Date
                                            <span class="required">*</span>
                                        </label>

                                        <input
                                            id="revisionDate"
                                            v-model="
                                                engineeringReview
                                                    .revisionDate
                                            "
                                            type="date"
                                            class="form-control"
                                            name="revisionDate"
                                            :aria-invalid="
                                                Boolean(errors.revisionDate)
                                            "
                                        >

                                        <small
                                            v-if="errors.revisionDate"
                                            class="text-danger"
                                        >
                                            {{ errors.revisionDate }}
                                        </small>
                                    </div>
                                </div>
                            </fieldset>

                            <!-- ENGINEERING APPROVAL -->
                            <fieldset class="form-section">
                                <legend class="ncr-section-heading">
                                    <i class="fas fa-clipboard-check" aria-hidden="true"></i>
                                    Engineering Approval
                                </legend>

                                <div class="row g-3">
                                    <div class="col-12 col-md-6">
                                        <label
                                            for="engineerId"
                                            class="form-label"
                                        >
                                            Engineer
                                            
                                        </label>

                                      <div class="form-control bg-light text-secondary">
                                            <i class="bi bi-person-check me-2"></i>
                                            Automatically assigned when login
                                        </div>

                                    </div>

                                    <div class="col-12 col-md-6">
                                        <label
                                            for="engineeringDate"
                                            class="form-label"
                                        >
                                            Engineering Date
                                            <span class="required">*</span>
                                        </label>

                                        <input
                                            id="engineeringDate"
                                            v-model="
                                                engineeringReview
                                                    .engineeringDate
                                            "
                                            type="date"
                                            class="form-control"
                                            name="engineeringDate"
                                            required
                                            :aria-invalid="
                                                Boolean(
                                                    errors.engineeringDate
                                                )
                                            "
                                        >

                                        <small
                                            v-if="errors.engineeringDate"
                                            class="text-danger"
                                        >
                                            {{ errors.engineeringDate }}
                                        </small>
                                    </div>

                                    <div class="col-12">
                                        <label
                                            for="engineeringApproval"
                                            class="form-label"
                                        >
                                            Engineering Approval
                                            <span class="required">*</span>
                                        </label>

                                        <input
                                            id="engineeringApproval"
                                            v-model="
                                                engineeringReview
                                                    .engineeringApproval
                                            "
                                            type="text"
                                            class="form-control"
                                            name="engineeringApproval"
                                            placeholder=" Enter approval or electronic signature"
                                            required
                                            :aria-invalid="
                                                Boolean(
                                                    errors
                                                        .engineeringApproval
                                                )
                                            "
                                        >

                                        <small
                                            v-if="
                                                errors.engineeringApproval
                                            "
                                            class="text-danger"
                                        >
                                            {{
                                                errors.engineeringApproval
                                            }}
                                        </small>

                                    </div>

                                    
                            <!-- Engineering review confirmation -->
                            <NCRReviewConfirmation
                                v-model="reviewConfirmed"
                                v-model:allow-contact="allowContact"
                                :error="confirmationError"
                                message="An email notification will be sent to the Purchasing / Operations department upon submission."
                                @update:model-value="confirmationError = ''"
                            />
                                </div>
                            </fieldset>

                            <p
                                id="form-message"
                                role="status"
                                aria-live="polite"
                            ></p>

                            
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
                                @click="saveEngineeringReview(true)"
                            >
                                <i class="fas fa-save" aria-hidden="true"></i>
                                Save as Draft
                            </button>

                            <button
                                type="button"
                                class="btn btn-primary ncr-btn"
                                @click="openSubmitConfirmation"
                            >
                                <i class="fas fa-paper-plane" aria-hidden="true"></i>
                                Submit 
                            </button>

                        </div>

                        </form>

                    </div>
                </section>

            </div>
        </div>
    </main>

<!-- SUBMIT CONFIRMATION MODAL -->
<!-- Shared Engineering submission confirmation -->
<NCRConfirmation
    :open="showSubmitConfirmation"
    title="Confirm Engineering Submission"
    question="Are you sure you want to submit this engineering review?"
    :ncr-number="selectedNcr?.ncrNumber"
    :current-stage="selectedNcr?.stage || 'Engineering Review'"
    next-stage="Operations Review"
    message="The engineering review will be saved, and the NCR will be forwarded to Purchasing. An email notification will be sent to the department for further review."
    @cancel="showSubmitConfirmation = false"
    @confirm="confirmEngineeringSubmission"
/>
</template>

<style scoped>
.main {
  background-color: #fff;
}

.content .form-control,
.conten .form-select {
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
/* Disposition instructions card */
.hidden-card{
    background-color: #F8FAFC;
    border: 1px solid #CBD5E0;
    border-radius: 10px;
    padding: 20px;
    margin: 12px 0 20px;
    border-bottom: 1px solid #CBD5E0;
}
/* Reduce unnecessary spacing between form sections */
fieldset {
    margin-bottom: 20px;
    padding-bottom: 12px;
    border-bottom: none;
}
</style>