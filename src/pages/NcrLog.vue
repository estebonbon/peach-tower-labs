<script setup>
import { computed, onMounted, ref } from 'vue';
import { useToast } from 'vue-toastification';
import axios from 'axios';
import NCRProgress from '../components/NCRProgress.vue';
import NCRConfirmation from '../components/NCRConfirmation.vue';
import { DEMO_NCR_ID, DEMO_NCR_NUMBER } from '../functions/demoData.js';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';

const toast = useToast();
const ncrs = ref([]);
const loading = ref(true);
const error = ref('');
const archivingIds = ref(new Set());
const resettingDemoIds = ref(new Set());
// Control the shared Archive confirmation popup.
const showArchiveConfirmation = ref(false);
const pendingArchive = ref(null);
const search = ref('');
const activeOnly = ref(false);
const closedOnly = ref(false);
const engineeringOnly = ref(false);
const stage = ref('');
const statusSortDirection = ref(null);

const filteredNcrs = computed(() => ncrs.value.filter((ncr) => {
    // Search by NCR number or supplier name.
    const searchText = search.value.trim().toLowerCase();

    const supplier = ncr.qualityInspector?.supplier
        || ncr.supplier
        || '';

    const matchesSearch =
        String(ncr.ncrNumber || '').toLowerCase().includes(searchText)
        || String(supplier).toLowerCase().includes(searchText);

    const matchesStatus = (!activeOnly.value && !closedOnly.value)
        || (activeOnly.value && ncr.status === 'Active')
        || (closedOnly.value && ncr.status === 'Closed');
    const engineeringRequired = ncr.qualityInspector?.engineeringRequired
        ?? ncr.engineeringRequired;
    const matchesEngineering = !engineeringOnly.value
        || String(engineeringRequired || '').trim().toLowerCase() === 'yes';
    const matchesStage = !stage.value || ncr.stage === stage.value;

    return matchesSearch && matchesStatus && matchesEngineering && matchesStage;
}));

const sortedNcrs = computed(() => {
    if (!statusSortDirection.value) {
        return filteredNcrs.value;
    }

    const direction = statusSortDirection.value === 'asc' ? 1 : -1;
    const stageOrder = {
        Completed: 0,
        'Final Review': 1,
        'Operations Review': 2,
        'Operations Draft': 2,
        'Operations Started': 2,
        'Start Operations': 2,
        'Engineering Review': 3,
        'Engineering Draft': 3,
        'Engineering Started': 3,
        'Start Engineering': 3,
        'QI Review': 4,
        'Quality Review': 4,
        'QI Started': 4,
        'QI Complete': 4
    };

    return [...filteredNcrs.value].sort((a, b) => {
        const aOrder = a.stage === 'Completed' || a.status === 'Closed' || a.status === 'Archived'
            ? stageOrder.Completed
            : stageOrder[a.stage] ?? Number.MAX_SAFE_INTEGER;
        const bOrder = b.stage === 'Completed' || b.status === 'Closed' || b.status === 'Archived'
            ? stageOrder.Completed
            : stageOrder[b.stage] ?? Number.MAX_SAFE_INTEGER;

        return (aOrder - bOrder) * direction;
    });
});

function toggleStatusSort() {
    statusSortDirection.value = statusSortDirection.value === 'asc'
        ? 'desc'
        : 'asc';
}

async function loadNcrs() {
    loading.value = true;
    error.value = '';

    try {
        const response = await axios.get('http://localhost:3000/ncrForms');
        ncrs.value = response.data;
    } catch (loadError) {
        console.error('Failed to load NCRs:', loadError);
        error.value = 'Unable to load NCRs. Check that the database server is running.';
    } finally {
        loading.value = false;
    }
}
function resetFilters() {
    search.value = '';
    activeOnly.value = false;
    closedOnly.value = false;
    engineeringOnly.value = false;
    statusSortDirection.value = null;
    stage.value = '';
}

function updateActiveFilter() {
    if (activeOnly.value) {
        closedOnly.value = false;
    }
}

function updateClosedFilter() {
    if (closedOnly.value) {
        activeOnly.value = false;
    }
}

// Open the confirmation popup for the selected NCR.
function requestArchive(ncr) {
    pendingArchive.value = ncr;
    showArchiveConfirmation.value = true;
}

// Cancel archiving unless the operation is in progress.
function cancelArchive() {
    if (pendingArchive.value &&
        archivingIds.value.has(pendingArchive.value.id)) {
        return;
    }

    showArchiveConfirmation.value = false;
    pendingArchive.value = null;
}

async function archiveNcr(ncr) {
    if (!ncr) {
        return;
    }

    if (archivingIds.value.has(ncr.id)) {
        return;
    }

    archivingIds.value = new Set(archivingIds.value).add(ncr.id);

    try {
        const archiveRecord = {
            ...ncr,
            status: 'Archived',
            archivedDate: new Date().toLocaleDateString('en-CA'),
            archiveReason: 'Completed NCR archived.'
        };
        const response = await axios.post(
            'http://localhost:3000/archives',
            archiveRecord
        );

        try {
            await axios.delete(
                `http://localhost:3000/ncrForms/${encodeURIComponent(ncr.id)}`
            );
        } catch (deleteError) {
            try {
                await axios.delete(
                    `http://localhost:3000/archives/${encodeURIComponent(response.data.id)}`
                );
            } catch (rollbackError) {
                console.error('Failed to roll back the archived NCR:', rollbackError);
                toast.error(
                    'The archive was created, but the original NCR could not be removed. Check both lists for duplicates.'
                );
                return;
            }

            throw deleteError;
        }

        ncrs.value = ncrs.value.filter(item => item.id !== ncr.id);
        showArchiveConfirmation.value = false;
        pendingArchive.value = null;
        toast.success(`NCR ${ncr.ncrNumber} archived.`);
    } catch (archiveError) {
        console.error('Failed to archive NCR:', archiveError);
        toast.error('Failed to archive the NCR.');
    } finally {
        const remainingIds = new Set(archivingIds.value);
        remainingIds.delete(ncr.id);
        archivingIds.value = remainingIds;
    }
}

async function resetDemoNcr(ncr) {
    if (String(ncr.id) !== DEMO_NCR_ID || resettingDemoIds.value.has(ncr.id)) {
        return;
    }

    resettingDemoIds.value = new Set(resettingDemoIds.value).add(ncr.id);

    try {
        const response = await axios.get(
            `http://localhost:3000/ncrForms/${encodeURIComponent(DEMO_NCR_ID)}`
        );
        if (
            String(response.data.id) !== DEMO_NCR_ID ||
            response.data.ncrNumber !== DEMO_NCR_NUMBER
        ) {
            throw new Error('The selected record does not match the demo NCR identifiers.');
        }

        await axios.delete(
            `http://localhost:3000/ncrForms/${encodeURIComponent(DEMO_NCR_ID)}`
        );
        ncrs.value = ncrs.value.filter(item => String(item.id) !== DEMO_NCR_ID);
        toast.success('Demo NCR reset. You can load the demo data and start again.');
    } catch (resetError) {
        console.error('Failed to reset the demo NCR:', resetError);
        toast.error('Could not reset the demo NCR. Please try again.');
    } finally {
        const remainingIds = new Set(resettingDemoIds.value);
        remainingIds.delete(ncr.id);
        resettingDemoIds.value = remainingIds;
    }
}

async function resetDemoFollowUp(ncr) {
    if (
        ncr.demoFollowUpOf !== DEMO_NCR_ID ||
        resettingDemoIds.value.has(ncr.id)
    ) {
        return;
    }

    resettingDemoIds.value = new Set(resettingDemoIds.value).add(ncr.id);

    try {
        const url = `http://localhost:3000/ncrForms/${encodeURIComponent(ncr.id)}`;
        const response = await axios.get(url);
        if (
            response.data.demoFollowUpOf !== DEMO_NCR_ID ||
            response.data.ncrNumber !== ncr.ncrNumber
        ) {
            throw new Error('The selected record is not the expected demo follow-up NCR.');
        }

        await axios.delete(url);
        ncrs.value = ncrs.value.filter(item => item.id !== ncr.id);
        toast.success(`Demo follow-up NCR ${ncr.ncrNumber} removed.`);
    } catch (resetError) {
        console.error('Failed to remove the demo follow-up NCR:', resetError);
        toast.error('Could not remove the demo follow-up NCR. Please try again.');
    } finally {
        const remainingIds = new Set(resettingDemoIds.value);
        remainingIds.delete(ncr.id);
        resettingDemoIds.value = remainingIds;
    }
}

onMounted(loadNcrs);
</script>

<template>
    <main class="row justify-content-center">
            <header class="form-header mb-4">
                <span class="header-extra">QUALITY MANAGEMENT NCR</span>
                <h1 class="h2 mb-2">NCR Log</h1>
                <p class="text-secondary mb-0">
                    View current and completed NCRs or update an existing report.
                </p>
                <EmployeeSessionHeader />
            </header>

            <div class="d-flex justify-content-between align-items-center gap-3 mb-4">
            <!-- NCR heading and report count -->
            <h2 class="ncr-list-heading" aria-live="polite">
                NCR Reports
                <span class="ncr-report-count">
                    {{ filteredNcrs.length }}
                </span>
            </h2>

            <RouterLink
                class="btn btn-primary ncr-btn"
                to="/reports/create"
            >
                <i class="fas fa-plus" aria-hidden="true"></i>
                Create NCR
            </RouterLink>

        </div>

            <!-- NCR search and filters -->
<section class="ncr-filter-card mb-4">

    <!-- Filter heading -->
    <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="ncr-filter-title mb-0">
            <i class="fas fa-filter me-2" aria-hidden="true"></i>
            Filter NCRs
        </h2>

        <button
            type="button"
            class="btn ncr-btn-secondary ncr-btn ncr-btn-sm"
            @click="resetFilters"
        >
            <i class="fas fa-undo" aria-hidden="true"></i>
            Reset Filters
        </button>
    </div>

            <!-- Search and stage filters -->
            <div class="row g-3">

                <div class="col-12 col-md-8">
                    <label for="ncrSearch" class="form-label">
                        Search NCR
                    </label>

                    <div class="input-group">
                        <span class="input-group-text bg-white">
                            <i class="fas fa-search" aria-hidden="true"></i>
                        </span>

                        <input
                            id="ncrSearch"
                            v-model="search"
                            class="form-control"
                            type="search"
                            placeholder="Search by NCR number or supplier"
                        >
                    </div>
                </div>

                <div class="col-12 col-md-4">
                    <label for="stageFilter" class="form-label">
                        Current Stage
                    </label>

                    <select
                        id="stageFilter"
                        v-model="stage"
                        class="form-select"
                    >
                        <option value="">All Stages</option>
                        <option>QI Review</option>
                        <option>Engineering Review</option>
                        <option>Engineering Draft</option>
                        <option>Operations Review</option>
                        <option>Operations Draft</option>
                        <option>Final Review</option>
                        <option>Completed</option>
                    </select>
                </div>

            </div>

            <!-- Status and Engineering filters -->
            <div class="d-flex flex-wrap align-items-center gap-4
                        border-top pt-3 mt-3">

                <div class="form-check">
                    <input
                        id="activeOnly"
                        v-model="activeOnly"
                        class="form-check-input"
                        type="checkbox"
                        @change="updateActiveFilter"
                    >
                    <label class="form-check-label" for="activeOnly">
                        Show Active
                    </label>
                </div>

                <div class="form-check">
                    <input
                        id="closedOnly"
                        v-model="closedOnly"
                        class="form-check-input"
                        type="checkbox"
                        @change="updateClosedFilter"
                    >
                    <label class="form-check-label" for="closedOnly">
                        Show Closed
                    </label>
                </div>

                <div class="form-check">
                    <input
                        id="engineeringOnly"
                        v-model="engineeringOnly"
                        class="form-check-input"
                        type="checkbox"
                    >
                    <label class="form-check-label" for="engineeringOnly">
                        Engineering Required
                    </label>
                </div>
            </div>
        </section>

            <div v-if="loading" class="py-4 text-center" role="status">Loading NCRs...</div>
            <div v-else-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
            <div v-else class="table-responsive ncr-log-table-wrapper">
                <table class="table ncr-log-table align-middle">
                    <thead>
                        <tr>
                            <th scope="col">NCR Number</th>
                            <th scope="col">Supplier</th>
                            <th scope="col">Date Created</th>
                            <th
                                scope="col"
                                :aria-sort="statusSortDirection === null
                                    ? 'none'
                                    : statusSortDirection === 'asc'
                                        ? 'ascending'
                                        : 'descending'"
                            >
                                <button
                                    class="status-sort-button"
                                    type="button"
                                    :aria-label="statusSortDirection === null
                                        ? 'Sort by NCR lifecycle progress'
                                        : `Sort by NCR lifecycle progress, ${statusSortDirection === 'asc' ? 'ascending' : 'descending'}`"
                                    @click="toggleStatusSort"
                                >
                                    Status
                                    <span aria-hidden="true">
                                        {{ statusSortDirection === 'asc' ? '↑' : statusSortDirection === 'desc' ? '↓' : '↕' }}
                                    </span>
                                </button>
                            </th>
                            <th scope="col">Current Stage</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for="ncr in sortedNcrs"
                            :key="ncr.id"
                            :class="{
                                'ncr-demo-row': String(ncr.id) === DEMO_NCR_ID &&
                                    ncr.ncrNumber === DEMO_NCR_NUMBER,
                                'ncr-demo-follow-up-row': ncr.demoFollowUpOf === DEMO_NCR_ID
                            }"
                        >
                            <td>{{ ncr.ncrNumber }}</td>
                            <td>{{ ncr.qualityInspector?.supplier || ncr.supplier || 'N/A' }}</td>
                            <td>{{ ncr.dateCreated }}</td>
                            <td>
                                <NCRProgress
                                    :stage="ncr.stage"
                                    :engineering-required="ncr.qualityInspector?.engineeringRequired"
                                />
                            </td>
                            <td><span class="ncr-stage">{{ ncr.stage || 'N/A' }}</span></td>
                            <td>
                                <!-- NCR actions based on the current stage -->
                                <div class="d-flex flex-nowrap align-items-center gap-3">

                                    <!-- View NCR details -->
                                    <RouterLink
                                        class="btn ncr-btn-secondary ncr-btn ncr-btn-sm"
                                        :to="{ name: 'details', query: { id: ncr.id } }"
                                    >
                                        <i class="fas fa-eye" aria-hidden="true"></i>
                                        Details
                                    </RouterLink>

                                    <!-- Archive completed NCR -->
                                    <button
                                        v-if="ncr.stage === 'Completed' || ncr.status === 'Closed'"
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        type="button"
                                        :disabled="archivingIds.has(ncr.id)"
                                        @click="requestArchive(ncr)"
                                    >
                                        <i class="fas fa-archive" aria-hidden="true"></i>
                                        {{ archivingIds.has(ncr.id) ? 'Archiving...' : 'Archive' }}
                                    </button>

                                    <!-- Continue the recursive demo NCR on the Quality form -->
                                    <RouterLink
                                        v-else-if="ncr.demoFollowUpOf === DEMO_NCR_ID"
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        :to="{
                                            name: 'create',
                                            query: {
                                                followUpId: ncr.id,
                                                followUpNumber: ncr.ncrNumber,
                                                previousNcrNumber: ncr.previousNcrNumber,
                                                demoFollowUp: DEMO_NCR_ID
                                            }
                                        }"
                                    >
                                        <i class="fas fa-edit" aria-hidden="true"></i>
                                        Continue QI
                                    </RouterLink>

                                    <!-- Create Operations review -->
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Operations Review'"
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        :to="{ name: 'purchasing-operations', query: { id: ncr.id } }"
                                    >
                                        <i class="fas fa-plus" aria-hidden="true"></i>
                                        Create Ops
                                    </RouterLink>

                                    <!-- Create Engineering review -->
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Engineering Review'"
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        :to="{ name: 'engineering-review', query: { id: ncr.id } }"
                                    >
                                        <i class="fas fa-plus" aria-hidden="true"></i>
                                        Create Eng
                                    </RouterLink>

                                    <!-- Edit Engineering draft -->
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Engineering Draft'"
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        :to="{ name: 'engineering-review', query: { id: ncr.id } }"
                                    >
                                        <i class="fas fa-edit" aria-hidden="true"></i>
                                        Edit Eng
                                    </RouterLink>

                                    <!-- Edit Operations draft -->
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Operations Draft'"
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        :to="{ name: 'purchasing-operations', query: { id: ncr.id } }"
                                    >
                                        <i class="fas fa-edit" aria-hidden="true"></i>
                                        Edit Ops
                                    </RouterLink>

                                    <!-- Final Quality Review -->
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Final Review'"
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        :to="{ name: 'final-review', query: { id: ncr.id } }"
                                    >
                                        <i class="fas fa-clipboard-check" aria-hidden="true"></i>
                                        Final Review
                                    </RouterLink>

                                    <!-- Edit Quality Inspector review -->
                                    <RouterLink
                                        v-else
                                        class="btn btn-primary ncr-btn ncr-btn-sm"
                                        :to="{ name: 'edit', query: { id: ncr.id } }"
                                    >
                                        <i class="fas fa-edit" aria-hidden="true"></i>
                                        Edit QI
                                    </RouterLink>

                                    <!-- Reset Demo NCR -->
                                    <button
                                        v-if="String(ncr.id) === DEMO_NCR_ID"
                                        class="demo-reset-button"
                                        type="button"
                                        title="Reset Demo NCR"
                                        aria-label="Reset Demo NCR"
                                        :disabled="resettingDemoIds.has(ncr.id)"
                                        @click="resetDemoNcr(ncr)"
                                    >
                                        ×
                                    </button>

                                    <!-- Reset the recursive follow-up created by the demo NCR -->
                                    <button
                                        v-if="ncr.demoFollowUpOf === DEMO_NCR_ID"
                                        class="demo-reset-button"
                                        type="button"
                                        :title="`Remove demo follow-up NCR ${ncr.ncrNumber}`"
                                        :aria-label="`Remove demo follow-up NCR ${ncr.ncrNumber}`"
                                        :disabled="resettingDemoIds.has(ncr.id)"
                                        @click="resetDemoFollowUp(ncr)"
                                    >
                                        ×
                                    </button>

                                </div>
                            </td>
                        </tr>
                        <tr v-if="sortedNcrs.length === 0">
                            <td colspan="6" class="text-center text-secondary py-4">No matching NCRs found.</td>
                        </tr>
                    </tbody>
                </table>
            </div>

          <!-- Shared Archive confirmation popup -->
            <NCRConfirmation
                :open="showArchiveConfirmation"
                title="Confirm Archive"
                question="Are you sure you want to archive this NCR?"
                :ncr-number="pendingArchive?.ncrNumber"
                transition-label="Status"
                current-stage="Closed"
                next-stage="Archived"
                message="The NCR will be moved to the Archives with all existing information preserved. It can be restored to the NCR Log when needed."
                confirm-text="Archive NCR"
                icon="fas fa-archive"
                :busy="pendingArchive && archivingIds.has(pendingArchive.id)"
                @cancel="cancelArchive"
                @confirm="archiveNcr(pendingArchive)"
            />
    </main>
</template>

<style scoped>
.status-sort-button {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
}

.status-sort-button:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
}

.ncr-log-table > tbody > tr.ncr-demo-row > * {
    background-color: #cff4fc !important;
}

.ncr-log-table > tbody > tr.ncr-demo-follow-up-row > * {
    background-color: #d1e7dd !important;
}

.demo-reset-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    min-width: 36px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #dc3545;
    cursor: pointer;
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1;
}

.demo-reset-button:hover:not(:disabled) {
    background: #f8d7da;
}

.demo-reset-button:disabled {
    cursor: wait;
    opacity: 0.6;
}

.demo-reset-button:focus-visible {
    outline: 2px solid #dc3545;
    outline-offset: 2px;
}
</style>
