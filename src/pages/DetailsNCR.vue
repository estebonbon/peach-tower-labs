<script setup>
import { ref, onMounted, computed, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import axios from 'axios';
import NCRWorkflow from '../components/NCRWorkflow.vue';
import { viewNCRReport } from '../functions/viewNCRReport.js'; 
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';

const ncr = ref(null);
const employee = ref(null);
const engineer = ref(null);
const loading = ref(true);
const error = ref('');
const opened = ref(['quality']);

const route = useRoute();
const ncrId = computed(() => route.query.id);
const isArchived = computed(() => route.name === 'archive-details');

const engineeringRequired = computed(() => {
    const value = inspector.value.engineeringRequired;

    return value === true ||
        String(value).trim().toLowerCase() === 'yes';
});



const inspector = computed(() => ({ ...Object.fromEntries(Object.entries(ncr.value || {}).filter(([key]) => !['qualityInspector', 'engineering', 'operations', 'finalReview'].includes(key))), ...ncr.value?.qualityInspector }));

// Use the saved workflow stage, including archived and legacy records.
const workflowStage = computed(() => {
    if (isArchived.value || ['Closed', 'Archived'].includes(ncr.value?.status)) return 'Completed';
    const aliases = { 'QI Complete': 'Operations Review', 'Start Engineering': 'Engineering Review' };
    return aliases[ncr.value?.stage] || ncr.value?.stage || 'QI Review';
});
const stageIndex = computed(() => ({
    'QI Review': 0, 'QI Started': 0, 'Engineering Review': 1,
    'Engineering Draft': 1, 'Operations Review': 2, 'Operations Draft': 2,
    'Final Review': 3, 'Completed': 4
}[workflowStage.value] ?? -1));
const canEdit = computed(() => !isArchived.value && ncr.value?.status === 'Active' && ['QI Review', 'QI Started'].includes(ncr.value?.stage));
const departmentKeys = ['quality', 'engineering', 'operations', 'final'];
function departmentStatus(key) {
    const index = departmentKeys.indexOf(key);
    const requirement = String(inspector.value.engineeringRequired).trim().toLowerCase();
    if (key === 'engineering' && ['no', 'false'].includes(requirement)) return 'Not Required';
    if (key === 'engineering' && !engineeringRequired.value) return 'Not Recorded';
    if (stageIndex.value < 0) return 'Unknown';
    if (stageIndex.value > index) return 'Completed';
    return stageIndex.value === index ? 'In Progress' : 'Pending';
}
function statusClass(key) {
    return { 'Completed': 'department-completed', 'In Progress': 'department-current' }[departmentStatus(key)] || 'department-pending';
}
function toggleSection(key) {
    opened.value = opened.value.includes(key) ? opened.value.filter(item => item !== key) : [...opened.value, key];
}
function toggleAll() {
    opened.value = opened.value.length === 4 ? [] : [...departmentKeys];
}
// Generate one report containing all applicable department information.
function viewReport() {
    if (!ncr.value) return;
    viewNCRReport({ ...ncr.value, qualityInspector: inspector.value }, {
        showEngineering: engineeringRequired.value,
        employeeName: employeeName.value,
        viewLabel: 'Complete NCR Report'
    });
}

const engineering = computed(() => ncr.value?.engineering || {});

const dispositionName = computed(() => {
    const value = engineering.value.engineeringDisposition;

    const dispositions = {
        'use-as-is': 'Use As Is',
        repair: 'Repair',
        rework: 'Rework',
        scrap: 'Scrap'
    };

    return dispositions[value] || displayValue(value);
});

const engineerName = computed(() => {
    if (!engineer.value) {
        return displayValue(engineering.value.engineerId);
    }

    const person = engineer.value;

    return person.name ||
        [person.firstName, person.lastName].filter(Boolean).join(' ') ||
        displayValue(engineering.value.engineerId);
});

const engineeringFields = computed(() => [
    { label: 'Engineering Disposition', value: dispositionName.value },
    { label: 'Customer Notification Required?', value: displayYesNo(engineering.value.customerNotificationRequired) },
    { label: 'Customer Message', value: engineering.value.customerMessage, description: true },
    { label: 'Disposition Instructions', value: engineering.value.dispositionInstructions, description: true },
    { label: 'Drawing Update Required?', value: displayYesNo(engineering.value.drawingUpdateRequired) },
    { label: 'Original Revision Number', value: engineering.value.originalRevisionNumber },
    { label: 'Updated Revision Number', value: engineering.value.updatedRevisionNumber },
    { label: 'Revision Date', value: engineering.value.revisionDate },
    { label: 'Engineer', value: engineerName.value },
    { label: 'Engineering Approval', value: engineering.value.engineeringApproval },
    { label: 'Engineering Date', value: engineering.value.engineeringDate },
    { label: 'Engineering Confirmed?', value: displayYesNo(engineering.value.engineeringConfirmed) },
    { label: 'Purchasing Notified?', value: displayYesNo(engineering.value.notifyPurchasing) }
]);

// Load the existing NCR and its employee information
async function getNCRDetails() {
    loading.value = true;
    error.value = '';
    ncr.value = null;
    employee.value = null;
    engineer.value = null;
    opened.value = ['quality'];

    try {
        if (!ncrId.value) {
            throw new Error('No NCR ID was provided.');
        }

        const collection = isArchived.value ? "archives" : "ncrForms";

        const response = await axios.get(
            `http://localhost:3000/${collection}/${encodeURIComponent(ncrId.value)}`
        );

        ncr.value = response.data;
        opened.value = ['Final Review', 'Completed'].includes(workflowStage.value)
            ? [...departmentKeys]
            : ['quality'];

        const inspectorId = inspector.value.employeeId;
        const engineerId = engineering.value.engineerId;

        if (inspectorId || engineerId) {
            const employeesResponse = await axios.get(
                'http://localhost:3000/employees'
            );

            employee.value = employeesResponse.data.find(
                person => String(person.id) === String(inspectorId)
            ) || null;
            engineer.value = employeesResponse.data.find(
                person => String(person.id) === String(engineerId)
            ) || null;
        }

    } catch (err) {
        console.error('Failed to load NCR details:', err);
        error.value = 'Unable to load this NCR report.';
    } finally {
        loading.value = false;
    }
}

// Display N/A for fields that have no value
function displayValue(value) {
    if (value === null || value === undefined || value === '') {
        return 'N/A';
    }

    return value;
}
//Use the saem Purchasing and Final Review fields on Details and in the pdf report
const closeoutSections = computed(() => {
    const operations = ncr.value?.operations;
    const finalReview = ncr.value?.finalReview;
    const sections = [];

    if (operations) {
        const decisions = {
            'return-rework': 'Return to Supplier for Rework',
            'return-replacement': 'Return to Supplier for Replacement',
            'rework-in-house': 'Rework In-House',
            'scrap-in-house': 'Scrap In-House',
            'defer-engineering': 'Defer for HBC Engineering Review'
        };

        const fields = [
            ['Preliminary Decision', decisions[operations.purchasingDecision] || operations.purchasingDecision],
            ['Was a CAR Raised?', displayYesNo(operations.carRaised)],
            ['Follow-up Required?', displayYesNo(operations.followUpRequired)],
            ['Operations Manager', operations.operationsManagerName],
            ['Operations Sign-off Date', operations.operationsManagerDate]
        ];

        if (operations.carRaised === 'yes') {
            fields.push(['CAR Number', operations.carNumber]);
        }

        if (operations.followUpRequired === 'yes') {
            fields.push(
                ['Follow-up Type', operations.followUpType],
                ['Expected Date', operations.expectedDate]
            );
        }

        sections.push({ title: 'Purchasing / Operations', fields });
    }

    if (finalReview) {
        const fields = [
            ['Re-Inspected Acceptable?', displayYesNo(finalReview.reinspectedAcceptable)],
            ['Inspector’s Name', finalReview.inspectorName],
            ['Inspection Date', finalReview.inspectionDate],
            ['NCR Closed?', displayYesNo(finalReview.ncrClosed)],
            ['Quality Department Sign-off', finalReview.qualityDepartment],
            ['Closure Date', finalReview.closureDate]
        ];

        if (finalReview.reinspectedAcceptable === 'no') {
            fields.push(['New NCR Number', finalReview.newNcrNumber]);
        }

        sections.push({ title: 'Final Review', fields });
    }

    return sections;
});

// Format yes/no values for display
function displayYesNo(value) {
    if (
        value === true ||
        String(value).trim().toLowerCase() === 'yes'
    ) {
        return 'Yes';
    }

    if (
        value === false ||
        String(value).trim().toLowerCase() === 'no'
    ) {
        return 'No';
    }

    return displayValue(value);
}

const processName = computed(() => {
    const process = inspector.value.processApplicable;

    if (process === 'supplier-rec-insp') {
        return 'Supplier / Receiving Inspection';
    }

    if (process === 'wip-production-order') {
        return 'WIP / Production Order';
    }

    return displayValue(process);
});

const employeeName = computed(() => {
    if (!employee.value) {
        return displayValue(inspector.value.employeeId);
    }

    const person = employee.value;

    return person.name ||
        [person.firstName, person.lastName].filter(Boolean).join(' ') ||
        displayValue(inspector.value.employeeId);
});

onMounted(() => {
    getNCRDetails();
});

watch(() => route.fullPath, getNCRDetails);
</script>

<template>
    <main>
        <div class="row justify-content-center">
            <div class="col-12">
                <section>
                    <div class="p-3 p-md-4">

                        <!-- Page Heading -->
                        <header class="form-header mb-4">
                            <div class="header-content">
                                <span class="header-extra">
                                    QUALITY MANAGEMENT NCR
                                </span>

                                <h1 class="h2 mb-2">
                                    Non-Conformance Report Details
                                </h1>

                                <p class="mb-0 text-secondary">
                                    CrossFire Canada — Document No. OPS-00011.
                                    Review the information recorded for this non-conformance report.
                                </p>
                            </div>
                            <EmployeeSessionHeader />
                        </header>

                        <div v-if="loading" class="py-5 text-center">
                            Loading NCR details...
                        </div>

                        <div v-else-if="error" class="alert alert-danger">
                            {{ error }}
                        </div>

                        <template v-else-if="ncr">

                            <!-- NCR number and status -->
                            <div class="report-summary mb-4">
                                <div>
                                    <span class="summary-label">NCR REPORT</span>
                                    <h2 class="report-number mb-0">
                                        {{ displayValue(ncr.ncrNumber) }}
                                    </h2>
                                </div>

                                <span
                                    class="status-badge"
                                    :class="['Closed', 'Archived'].includes(ncr.status) ? 'closed' : 'active'"
                                >
                                    {{ displayValue(ncr.status) }}
                                </span>
                            </div>

                            <NCRWorkflow :stage="workflowStage" :engineering-required="inspector.engineeringRequired" />
                            <div class="department-toolbar">
                                <h2>Department Reviews</h2>
                                <button type="button" class="btn ncr-btn ncr-btn-secondary ncr-btn-sm" @click="toggleAll">
                                    {{ opened.length === 4 ? 'Collapse All' : 'Expand All' }}
                                </button>
                            </div>
<section class="department-card">
    <h2 class="department-heading">
        <button type="button" class="department-toggle" :aria-expanded="opened.includes('quality')" aria-controls="department-quality" @click="toggleSection('quality')">
            <i class="fas fa-clipboard-check" aria-hidden="true"></i>
            <span class="department-name">Quality Inspection<small :class="statusClass('quality')">{{ departmentStatus('quality') }}</small></span>
            <i :class="opened.includes('quality') ? 'fas fa-chevron-up' : 'fas fa-chevron-down'" aria-hidden="true"></i>
        </button>
    </h2>
    <div id="department-quality" v-show="opened.includes('quality')" class="department-content">
                            <!-- Report Information -->
                            <section class="detail-section">
                                <h2 class="section-heading">
                                    Report Information
                                </h2>

                                <div class="row g-4">
                                    <div class="col-md-4">
                                        <div class="detail-label">NCR Number</div>
                                        <div class="detail-value">
                                            {{ displayValue(ncr.ncrNumber) }}
                                        </div>
                                    </div>

                                    <div class="col-md-4">
                                        <div class="detail-label">Date Created</div>
                                        <div class="detail-value">
                                            {{ displayValue(ncr.dateCreated) }}
                                        </div>
                                    </div>

                                    <div class="col-md-4">
                                        <div class="detail-label">Quality Inspector</div>
                                        <div class="detail-value">
                                            {{ employeeName }}
                                        </div>
                                    </div>
                                </div>
                            </section>

                            <!-- Supplier and Product Information -->
                            <section class="detail-section">
                                <h2 class="section-heading">
                                    Supplier &amp; Product Information
                                </h2>

                                <div class="row g-4">
                                    <div class="col-md-6">
                                        <div class="detail-label">Supplier</div>
                                        <div class="detail-value">
                                            {{ displayValue(inspector.supplier) }}
                                        </div>
                                    </div>

                                    <div class="col-md-6">
                                        <div class="detail-label">Product ID / SAP Number</div>
                                        <div class="detail-value">
                                            {{ displayValue(inspector.productId) }}
                                        </div>
                                    </div>

                                    <div class="col-12">
                                        <div class="detail-label">Item Description</div>
                                        <div class="detail-value">
                                            {{ displayValue(inspector.itemDescription) }}
                                        </div>
                                    </div>

                                    <div class="col-md-4">
                                        <div class="detail-label">PO / Production Number</div>
                                        <div class="detail-value">
                                            {{ displayValue(
                                                inspector.poOrProdNum ??
                                                inspector.referenceNumber
                                            ) }}
                                        </div>
                                    </div>

                                    <div class="col-md-4">
                                        <div class="detail-label">Sales Order Number</div>
                                        <div class="detail-value">
                                            {{ displayValue(inspector.salesOrderNumber) }}
                                        </div>
                                    </div>

                                    <div class="col-md-4">
                                        <div class="detail-label">Previous NCR Number</div>
                                        <div class="detail-value">
                                            {{ displayValue(inspector.previousNcrNumber) }}
                                        </div>
                                    </div>
                                </div>
                            </section>

                            <!-- Defect Information -->
                            <section class="detail-section">
                                <h2 class="section-heading">
                                    Defect Information
                                </h2>

                                <div class="row g-4">
                                    <div class="col-md-4">
                                        <div class="detail-label">Item Marked Nonconforming</div>
                                        <div class="detail-value">
                                            {{ displayYesNo(inspector.itemMarkedNonconforming) }}
                                        </div>
                                    </div>

                                    <div class="col-md-4">
                                        <div class="detail-label">Quantity Received</div>
                                        <div class="detail-value">
                                            {{ displayValue(inspector.quantityReceived) }}
                                        </div>
                                    </div>

                                    <div class="col-md-4">
                                        <div class="detail-label">Quantity Defective</div>
                                        <div class="detail-value">
                                            {{ displayValue(inspector.quantityDefective) }}
                                        </div>
                                    </div>

                                    <div class="col-12">
                                        <div class="detail-label">Defect Description</div>
                                        <div class="description-box">
                                            {{ displayValue(inspector.defectDescription) }}
                                        </div>
                                    </div>
                                </div>
                            </section>

<section class="detail-section"><h2 class="section-heading">Review Requirements</h2><div class="row g-4">                                    <div class="col-md-6">
                                        <div class="detail-label">Process Applicable</div>
                                        <div class="detail-value">
                                            {{ processName }}
                                        </div>
                                    </div>

                                    <div class="col-md-6">
                                        <div class="detail-label">Engineering Review Required?</div>
                                        <div class="detail-value">
                                            {{ displayYesNo(inspector.engineeringRequired) }}
                                        </div>
                                    </div>

</div></section>

    </div>
</section>
<section class="department-card">
    <h2 class="department-heading">
        <button type="button" class="department-toggle" :aria-expanded="opened.includes('engineering')" aria-controls="department-engineering" @click="toggleSection('engineering')">
            <i class="fas fa-cogs" aria-hidden="true"></i>
            <span class="department-name">Engineering Review<small :class="statusClass('engineering')">{{ departmentStatus('engineering') }}</small></span>
            <i :class="opened.includes('engineering') ? 'fas fa-chevron-up' : 'fas fa-chevron-down'" aria-hidden="true"></i>
        </button>
    </h2>
    <div id="department-engineering" v-show="opened.includes('engineering')" class="department-content">
                            <!-- Engineering Review -->
                            <section class="detail-section">
                                <h2 class="section-heading">
                                    Engineering Review
                                </h2>

                                <div class="row g-4">
                                    <template v-if="engineeringRequired">
                                        <div
                                            v-for="field in engineeringFields"
                                            :key="field.label"
                                            :class="field.description ? 'col-12' : 'col-md-6'"
                                        >
                                            <div class="detail-label">{{ field.label }}</div>
                                            <div :class="field.description ? 'description-box' : 'detail-value'">
                                                {{ displayValue(field.value) }}
                                            </div>
                                        </div>
                                    </template>
<p v-else class="text-secondary mb-0">{{ departmentStatus('engineering') === 'Not Required' ? 'Engineering review is not required.' : 'Engineering requirement has not been recorded.' }}</p>
                                </div>
                            </section> 

    </div>
</section>
<section class="department-card">
    <h2 class="department-heading">
        <button type="button" class="department-toggle" :aria-expanded="opened.includes('operations')" aria-controls="department-operations" @click="toggleSection('operations')">
            <i class="fas fa-boxes" aria-hidden="true"></i>
            <span class="department-name">Purchasing Review<small :class="statusClass('operations')">{{ departmentStatus('operations') }}</small></span>
            <i :class="opened.includes('operations') ? 'fas fa-chevron-up' : 'fas fa-chevron-down'" aria-hidden="true"></i>
        </button>
    </h2>
    <div id="department-operations" v-show="opened.includes('operations')" class="department-content">
<div v-if="closeoutSections.find(section => section.title === 'Purchasing / Operations')?.fields.length" class="row g-3">
    <div v-for="[label, value] in closeoutSections.find(section => section.title === 'Purchasing / Operations').fields" :key="label" class="col-md-6">
        <div class="detail-label">{{ label }}</div><div class="detail-value">{{ displayValue(value) }}</div>
    </div>
</div>
<p v-else class="text-secondary mb-0">No review information recorded yet.</p>
    </div>
</section>
<section class="department-card">
    <h2 class="department-heading">
        <button type="button" class="department-toggle" :aria-expanded="opened.includes('final')" aria-controls="department-final" @click="toggleSection('final')">
            <i class="fas fa-clipboard-list" aria-hidden="true"></i>
            <span class="department-name">Final Quality Review<small :class="statusClass('final')">{{ departmentStatus('final') }}</small></span>
            <i :class="opened.includes('final') ? 'fas fa-chevron-up' : 'fas fa-chevron-down'" aria-hidden="true"></i>
        </button>
    </h2>
    <div id="department-final" v-show="opened.includes('final')" class="department-content">
<div v-if="closeoutSections.find(section => section.title === 'Final Review')?.fields.length" class="row g-3">
    <div v-for="[label, value] in closeoutSections.find(section => section.title === 'Final Review').fields" :key="label" class="col-md-6">
        <div class="detail-label">{{ label }}</div><div class="detail-value">{{ displayValue(value) }}</div>
    </div>
</div>
<p v-else class="text-secondary mb-0">No review information recorded yet.</p>
    </div>
</section>
                            <!-- NAVIGATION BUTTONS - Shared NCR styles and icons -->
                            <div class="ncr-form-actions">

                                <!-- Return to NCR Log or Archives -->
                                <RouterLink
                                    :to="isArchived ? { name: 'archive' } : { name: 'ncr-log' }"
                                    class="btn btn-outline-secondary ncr-btn me-md-auto"
                                >
                                    <i class="fas fa-arrow-left" aria-hidden="true"></i>
                                    {{ isArchived ? 'Back to Archives' : 'Back to NCR Log' }}
                                </RouterLink>

                                <!-- View PDF report -->
                                <button
                                    type="button"
                                    class="btn ncr-btn ncr-btn-secondary"
                                    @click="viewReport"
                                >
                                    <i class="fas fa-file-pdf" aria-hidden="true"></i>
                                    View Report
                                </button>

                                <!-- Edit active NCR -->
                                <RouterLink
                                    v-if="canEdit"
                                    :to="{ name: 'edit', query: { id: ncrId } }"
                                    class="btn btn-primary ncr-btn"
                                >
                                    <i class="fas fa-edit" aria-hidden="true"></i>
                                    Edit NCR
                                </RouterLink>

                            </div>

                        </template>

                        <div v-else class="alert alert-warning">
                            NCR not found.
                        </div>

                    </div>
                </section>
            </div>
        </div>
    </main>
</template>

<style scoped>
.main {
    background-color: white;
    width: 100%;
    min-height: 100vh;
    box-sizing: border-box;
}

.form-header {
    background: #e8eef5;
    border-left: 6px solid #193b59;
    border-radius: 12px;
    padding: 32px;
}

.header-extra {
    color: #536c83;
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 2px;
}

.form-header h1 {
    color: #193b59;
    font-weight: 700;
    margin-top: 14px;
}

.report-summary {
    background: #f3f6f9;
    border: 1px solid #e1e7ed;
    border-radius: 10px;
    padding: 22px 26px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
}

.summary-label {
    color: #65798b;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 1.5px;
}

.report-number {
    color: #193b59;
    font-size: 1.6rem;
    font-weight: 700;
    margin-top: 6px;
}

.status-badge {
    border-radius: 30px;
    padding: 7px 16px;
    font-size: 0.85rem;
    font-weight: 700;
}

.status-badge.active {
    background: #e3f3e9;
    color: #226b43;
}

.status-badge.closed {
    background: #e9edf1;
    color: #536170;
}

.detail-section {
    padding: 28px 0;
    border-bottom: 1px solid #e0e6ed;
}

.section-heading {
    color: #193b59;
    font-size: 1.45rem;
    font-weight: 700;
    margin-bottom: 28px;
}

.detail-label {
    color: #6c7d8b;
    font-size: 0.85rem;
    font-weight: 600;
    margin-bottom: 8px;
}

.detail-value {
    color: #23384b;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
}

.description-box {
    background: #f4f6f8;
    border: 1px solid #e0e6ed;
    border-radius: 8px;
    padding: 18px;
    color: #23384b;
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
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

.department-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; }
.department-toolbar h2 { font-size: 20px; color: #173451; margin: 0; }
.department-card { border: 1px solid #dce4ed; border-radius: 10px; margin-bottom: 12px; }
.department-heading { margin: 0; }
.department-toggle { display: flex; align-items: center; gap: 14px; width: 100%; text-align: left; border: 0; border-radius: 9px; background: #f5f7fa; color: #173451; padding: 14px 18px; font-size: 17px; font-weight: 600; }
.department-toggle:hover { background: #e8eef5; }
.department-toggle:focus-visible { outline: 2px solid #173451; outline-offset: 2px; }
.department-name { flex: 1; }
.department-name small { display: block; font-size: 12px; margin-top: 4px; }
.department-completed { color: #198754; }
.department-current { color: #173451; }
.department-pending { color: #64748b; }
.department-content { padding: 16px 20px; border-top: 1px solid #dce4ed; }
.department-content .detail-section { padding: 14px 0; }
.department-content .detail-section:last-child { border-bottom: 0; }
.department-content .section-heading { font-size: 17px; margin-bottom: 16px; }
@media (max-width: 576px) { .department-toggle { padding: 12px; font-size: 15px; } .department-content { padding: 12px; } .department-toolbar h2 { font-size: 16px; } }
</style>