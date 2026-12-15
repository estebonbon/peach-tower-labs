<script setup>
import { computed, onMounted, ref } from 'vue';
import axios from 'axios';
import { useToast } from 'vue-toastification';
import NCRConfirmation from '../components/NCRConfirmation.vue';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';

const toast = useToast();
const archives = ref([]);
const loading = ref(true);
const error = ref('');
// Archive search, filters and sorting.
const search = ref('');
const archiveYear = ref('');
const engineeringOnly = ref(false);
const dateSortDirection = ref(null);

// Restore confirmation and loading state.
// Control the shared Restore confirmation popup.
const showRestoreConfirmation = ref(false);
const pendingRestore = ref(null);
const restoring = ref(false);

// Generate available archive years from the database.
const archiveYears = computed(() => {
    const years = archives.value
        .map(ncr => String(ncr.archivedDate || '').slice(0, 4))
        .filter(year => /^\d{4}$/.test(year));

    return [...new Set(years)].sort((a, b) => b - a);
});

// Filter archived NCRs by search, year and engineering requirement.
const filteredArchives = computed(() => {
    return archives.value.filter(ncr => {

        const searchText = search.value.trim().toLowerCase();

        const supplier = ncr.qualityInspector?.supplier
            || ncr.supplier
            || '';

        const engineeringRequired =
            ncr.qualityInspector?.engineeringRequired
            ?? ncr.engineeringRequired;

        const matchesSearch =
            String(ncr.ncrNumber || '').toLowerCase().includes(searchText)
            || String(supplier).toLowerCase().includes(searchText);

        const matchesYear =
            !archiveYear.value
            || String(ncr.archivedDate || '').startsWith(archiveYear.value);

        const matchesEngineering =
            !engineeringOnly.value
            || ['yes', 'true'].includes(
                String(engineeringRequired).toLowerCase()
            );

        return matchesSearch && matchesYear && matchesEngineering;
    });
});

// Sort the filtered reports by archived date.
const sortedArchives = computed(() => {
    const reports = [...filteredArchives.value];

    if (!dateSortDirection.value) return reports;

    return reports.sort((a, b) => {
        const dateA = String(a.archivedDate || '');
        const dateB = String(b.archivedDate || '');

        // Keep records with missing dates at the bottom.
        if (!dateA && !dateB) return 0;
        if (!dateA) return 1;
        if (!dateB) return -1;

        return dateSortDirection.value === 'asc'
            ? dateA.localeCompare(dateB)
            : dateB.localeCompare(dateA);
    });
});

// Switch between ascending and descending date order.
function toggleDateSort() {
    dateSortDirection.value =
        dateSortDirection.value === 'asc' ? 'desc' : 'asc';
}

// Clear all archive filters and sorting.
function resetFilters() {
    search.value = '';
    archiveYear.value = '';
    engineeringOnly.value = false;
    dateSortDirection.value = null;
}

async function loadArchives() {
    try {
        const response = await axios.get('http://localhost:3000/archives');
        archives.value = response.data;
    } catch (loadError) {
        console.error('Failed to load archived NCRs:', loadError);
        error.value = 'Unable to load archived reports. Check that the database server is running.';
        toast.error('Failed to load archived reports.');
    } finally {
        loading.value = false;
    }
}

// Open the confirmation popup for the selected NCR.
function requestRestore(ncr) {
    pendingRestore.value = ncr;
    showRestoreConfirmation.value = true;
}

// Close the popup without restoring the NCR.
function cancelRestore() {
    if (restoring.value) return;

    showRestoreConfirmation.value = false;
    pendingRestore.value = null;
}

onMounted(loadArchives);

// Move an archived NCR back to the NCR Log.
async function restoreNcr(ncr) {
    if (!ncr || restoring.value) return;

    restoring.value = true;

    try {
        // Check for duplicate records before restoring.
        const existing = await axios.get(
            'http://localhost:3000/ncrForms'
        );

        const duplicate = existing.data.some(item =>
            String(item.id) === String(ncr.id) ||
            item.ncrNumber === ncr.ncrNumber
        );

        if (duplicate) {
            toast.error('This NCR already exists in the NCR Log.');
            return;
        }

        // Keep all NCR information and remove archive-only fields.
        const restoredNcr = {
            ...ncr,
            status: 'Closed',
            stage: 'Completed'
        };

        delete restoredNcr.archivedDate;
        delete restoredNcr.archiveReason;

        // Add the restored NCR back to the NCR Log.
        const response = await axios.post(
            'http://localhost:3000/ncrForms',
            restoredNcr
        );

        try {
            // Remove the original record from the archive.
            await axios.delete(
                `http://localhost:3000/archives/${encodeURIComponent(ncr.id)}`
            );
        } catch (deleteError) {
            // Roll back the restore if archive removal fails.
            try {
                await axios.delete(
                    `http://localhost:3000/ncrForms/${encodeURIComponent(response.data.id)}`
                );
            } catch (rollbackError) {
                console.error('Restore rollback failed:', rollbackError);
                toast.error('Restore incomplete. Check both lists for duplicates.');
                return;
            }

            throw deleteError;
        }

        // Update the displayed archive list.
        archives.value = archives.value.filter(
            item => item.id !== ncr.id
        );

        showRestoreConfirmation.value = false;
        pendingRestore.value = null;

        toast.success(`NCR ${ncr.ncrNumber} restored successfully!`);

    } catch (restoreError) {
        console.error('Failed to restore NCR:', restoreError);
        toast.error('Failed to restore the NCR.');
    } finally {
        restoring.value = false;
    }
}

</script>

<template>
    <main class="archive-section">
        <header class="form-header">
            <span class="header-extra">QUALITY MANAGEMENT NCR</span>
            <h1>Archived Non-Conformance Reports</h1>
            <p>Review archived reports and their non-conformance details.</p>
            <EmployeeSessionHeader />
        </header>

        <div class="d-flex justify-content-between align-items-center gap-3 mb-4">
            <!-- Archive heading and report count -->
            <h2 class="ncr-list-heading" aria-live="polite">
                Archived Reports
                <span class="ncr-report-count">
                    {{ filteredArchives.length }}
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

        <!-- Archive search and filters -->
        <section class="ncr-filter-card mb-4">

            <!-- Filter heading -->
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h2 class="ncr-filter-title mb-0">
                    <i class="fas fa-filter me-2" aria-hidden="true"></i>
                    Filter Archived NCRs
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

            <!-- Search and archive year -->
            <div class="row g-3">

                <div class="col-12 col-md-8">
                    <label for="archiveSearch" class="form-label">
                        Search NCR
                    </label>

                    <div class="input-group">
                        <span class="input-group-text bg-white">
                            <i class="fas fa-search" aria-hidden="true"></i>
                        </span>

                        <input
                            id="archiveSearch"
                            v-model="search"
                            class="form-control"
                            type="search"
                            placeholder="Search by NCR number or supplier"
                        >
                    </div>
                </div>

                <div class="col-12 col-md-4">
                    <label for="archiveYear" class="form-label">
                        Archive Year
                    </label>

                    <select
                        id="archiveYear"
                        v-model="archiveYear"
                        class="form-select"
                    >
                        <option value="">All Years</option>

                        <option
                            v-for="year in archiveYears"
                            :key="year"
                            :value="year"
                        >
                            {{ year }}
                        </option>
                    </select>
                </div>

            </div>

            <!-- Engineering filter -->
            <div class="d-flex flex-wrap align-items-center gap-4
                        border-top pt-3 mt-3">

                <div class="form-check">
                    <input
                        id="archiveEngineering"
                        v-model="engineeringOnly"
                        class="form-check-input"
                        type="checkbox"
                    >

                    <label class="form-check-label" for="archiveEngineering">
                        Engineering Required
                    </label>
                </div>

            </div>
        </section>

        <div v-if="loading" class="py-4 text-center" role="status">Loading archived reports...</div>
        <div v-else-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
        <div v-else class="archive-table-wrapper" role="region" aria-label="Archived reports table" tabindex="0">
            <table class="archive-table">
                <caption>Archived NCR records</caption>
                <thead>
                    <tr>
                        <th scope="col">NCR Number</th>
                        <th scope="col">Supplier</th>
                        <th scope="col">Product</th>
                        <!-- Sort archived reports by date -->
                        <th
                            scope="col"
                            :aria-sort="dateSortDirection === 'asc'
                                ? 'ascending'
                                : dateSortDirection === 'desc'
                                    ? 'descending'
                                    : 'none'"
                        >
                            <button
                                type="button"
                                class="archive-sort-btn"
                                @click="toggleDateSort"
                            >
                                Archived Date
                                <i
                                    :class="dateSortDirection === 'asc'
                                        ? 'fas fa-sort-up'
                                        : dateSortDirection === 'desc'
                                            ? 'fas fa-sort-down'
                                            : 'fas fa-sort'"
                                    aria-hidden="true"
                                ></i>
                            </button>
                        </th>
                        <th scope="col">Status</th>
                        <!--<th scope="col">Details</th>-->
                        <th scope="col">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="ncr in sortedArchives" :key="ncr.id">
                        <th scope="row">{{ ncr.ncrNumber }}</th>
                        <td>
                        {{ ncr.qualityInspector?.supplier || ncr.supplier || 'N/A' }}
                        </td>

                        <td>
                            {{ ncr.qualityInspector?.itemDescription || ncr.itemDescription || 'N/A' }},
                            SAP No. {{ ncr.qualityInspector?.productId || ncr.productId || 'N/A' }}
                        </td>
                        <td>{{ ncr.archivedDate }}</td>
                        <td><span class="archive-status">{{ ncr.status }}</span></td>
                        <!-- <td>
                            <RouterLink
                                class="btn archive-details-btn"
                                :to="{ name: 'archive-details', query: { id: ncr.id } }"
                            >
                                Details
                            </RouterLink>
                        </td> -->

                        <!-- Archive actions - View details or restore NCR -->
                        <td>
                            <div class="d-flex flex-wrap gap-2">

                                <RouterLink
                                    class="btn ncr-btn ncr-btn-secondary ncr-btn-sm"
                                    :to="{ name: 'archive-details', query: { id: ncr.id } }"
                                >
                                    <i class="fas fa-eye" aria-hidden="true"></i>
                                    Details
                                </RouterLink>

                                <button
                                    type="button"
                                    class="btn btn-outline-success ncr-btn ncr-btn-sm"
                                    :disabled="restoring"
                                    @click="requestRestore(ncr)"
                                >
                                    <i class="fas fa-undo" aria-hidden="true"></i>
                                    Restore
                                </button>

                            </div>
                        </td>

                    </tr>
                    <tr v-if="sortedArchives.length === 0">
                    <td colspan="6" class="text-center text-secondary py-4">
                        {{ archives.length === 0
                            ? 'No archived reports found.'
                            : 'No archived reports match your filters.' }}
                    </td>
                </tr>
                </tbody>
            </table>
        </div>
        <p class="archive-footer">Archive data is provided by the local JSON Server database.</p>
    </main>

<!-- Shared Archive Restore confirmation popup -->
<NCRConfirmation
    :open="showRestoreConfirmation"
    title="Confirm Restore"
    question="Are you sure you want to restore this NCR?"
    :ncr-number="pendingRestore?.ncrNumber"
    transition-label="Status"
    current-stage="Archived"
    next-stage="Closed"
    message="The NCR will return to the NCR Log as a closed report, with all existing information preserved."
    confirm-text="Restore NCR"
    icon="fas fa-undo text-success"
    :busy="restoring"
    @cancel="cancelRestore"
    @confirm="restoreNcr(pendingRestore)"
/>
</template>
<style scoped>

/* Archived Date sorting button */
.archive-sort-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: transparent;
    border: none;
    color: inherit;
    font: inherit;
    padding: 0;
    cursor: pointer;
}

.archive-sort-btn:focus-visible {
    outline: 2px solid #173451;
    outline-offset: 4px;
}

</style>

