<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';
import { useToast } from 'vue-toastification';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const ncr = ref(null);
const loading = ref(true);
const saving = ref(false);
const error = ref('');

const form = reactive({
    reinspectedAcceptable: '',
    newNcrNumber: '',
    inspectorName: '',
    inspectionDate: '',
    qualityDepartment: '',
    closureDate: ''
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

//Save the final Quality review and mark the NCR closed so it can be archived
async function closeNcr() {
    if (saving.value || !ncr.value) return;

    error.value = '';

    if (!form.inspectorName || !form.qualityDepartment ||
        (form.reinspectedAcceptable === 'no' && !form.newNcrNumber)) {
        error.value = 'Enter the inspector, Quality Department sign-off, and new NCR number if required.';
        return;
    }

    const url = recordUrl.value;
    saving.value = true;

    try {
        //Check the NCR is waitiing for final review before closing it
        const { data } = await axios.get(url);

        if (data.stage !== 'Final Review' || data.status === 'Closed') {
            error.value = 'This NCR is no longer awaiting final review.';
            return;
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

        toast.success('NCR closed.');
        await router.push({ name: 'ncr-log' });
    } catch {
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
            </header>

            <p v-if="loading" role="status">Loading NCR…</p>
            <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>

            <template v-if="ncr">
                <p class="required-note">
                    <span class="required">*</span> Required field
                </p>

                <form @submit.prevent="closeNcr">
                    <fieldset class="form-section">
                        <legend class="section-title">NCR Information</legend>

                        <div class="row g-3 align-items-end">
                            <div class="col-12 col-md-6">
                                <label for="reviewNcrNumber" class="form-label">NCR Number</label>
                                <input
                                    id="reviewNcrNumber"
                                    :value="ncr.ncrNumber"
                                    class="form-control"
                                    readonly
                                >
                            </div>
                            <div class="col-12 col-md-6">
                                <RouterLink
                                    :to="{ name: 'details', query: { id: ncr.id } }"
                                    class="btn btn-secondary"
                                >
                                    View NCR Details
                                </RouterLink>
                            </div>
                        </div>
                    </fieldset>

                    <fieldset class="form-section" :disabled="saving">
                        <legend class="section-title">Re-inspection</legend>

                        <div class="row g-3">
                            <div class="col-12 col-md-6">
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
                                    v-model.trim="form.newNcrNumber"
                                    class="form-control"
                                    required
                                >
                            </div>

                            <div class="col-12">
                                <div class="row g-3">
                                    <div class="col-12 col-md-6">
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
                                    <div class="col-12 col-md-6">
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
                            </div>
                        </div>
                    </fieldset>

                    <fieldset class="form-section" :disabled="saving">
                        <legend class="section-title">Quality Closeout</legend>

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
                            <div class="col-12">
                                <div class="form-check">
                                    <input
                                        id="ncrClosed"
                                        type="checkbox"
                                        class="form-check-input"
                                        required
                                    >
                                    <label for="ncrClosed" class="form-check-label">
                                        Confirm NCR closure <span class="required">*</span>
                                    </label>
                                </div>
                            </div>
                        </div>
                    </fieldset>

                    <div class="action-buttons d-flex flex-wrap gap-3 mt-4">
                        <button type="submit" class="btn btn-primary" :disabled="saving">
                            {{ saving ? 'Closing…' : 'Close NCR' }}
                        </button>
                        <RouterLink :to="{ name: 'ncr-log' }" class="btn btn-secondary">
                            Back to NCR Log
                        </RouterLink>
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
</template>