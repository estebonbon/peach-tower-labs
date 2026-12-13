<script setup>
import { ref, watch } from 'vue';

// Confirmation information supplied by each NCR page.
const props = defineProps({
    open: Boolean,
    title: {
        type: String,
        default: 'Confirm Submission'
    },
    question: {
        type: String,
        default: 'Are you sure you want to submit this NCR?'
    },
    ncrNumber: String,
    currentStage: String,
    nextStage: String,
    transitionLabel: {
        type: String,
        default: 'Stage'
    },
    message: String,
    confirmText: {
        type: String,
        default: 'Confirm Submission'
    },
    icon: {
        type: String,
        default: 'fas fa-paper-plane'
    },
    confirmClass: {
        type: String,
        default: 'btn-success'
    },
    busy: Boolean,

    showReport: {
        type: Boolean,
        default: false
    }
});

const emit = defineEmits(['confirm', 'cancel', 'view-report']);
const dialog = ref(null);

// Open or close the shared confirmation popup.
watch(() => props.open, (open) => {
    if (open && !dialog.value?.open) {
        dialog.value?.showModal();
    } else if (!open && dialog.value?.open) {
        dialog.value?.close();
    }
}, { flush: 'post' });

// Prevent cancellation while saving.
function cancel() {
    if (!props.busy) {
        emit('cancel');
    }
}
</script>

<template>
    <!-- Shared confirmation popup for all NCR pages -->
    <dialog
        ref="dialog"
        class="ncr-confirmation"
        aria-labelledby="ncr-confirmation-title"
        @cancel.prevent="cancel"
    >
        <!-- Popup heading -->
        <h2 id="ncr-confirmation-title">
            <i :class="icon" aria-hidden="true"></i>
            {{ title }}
        </h2>

        <p>{{ question }}</p>

        <!-- NCR information and stage transition -->
        <div class="bg-light rounded p-3 mb-3">

            <div class="confirmation-row mb-2">
                <strong>NCR Number:</strong>
                <span>{{ ncrNumber || 'New NCR' }}</span>
            </div>

            <div class="confirmation-row">
                <strong>{{ transitionLabel }}:</strong>

                <div class="d-flex align-items-center flex-wrap gap-2">

                    <span class="badge bg-secondary">
                        {{ currentStage }}
                    </span>

                    <i class="fas fa-arrow-right"
                       aria-hidden="true"></i>

                    <span class="badge bg-success">
                        {{ nextStage }}
                    </span>

                </div>
            </div>

        </div>

        <!-- Describe what happens after confirmation -->
        <p class="text-secondary small mb-3">
            {{ message }}
        </p>

        <div class="confirmation-actions border-top pt-3 mt-3">

            <!-- Optional View Report button -->
            <button
                v-if="props.showReport"
                type="button"
                class="btn ncr-btn ncr-btn-secondary"
                :disabled="busy"
                @click="emit('view-report')"
            >
                <i class="fas fa-file-pdf" aria-hidden="true"></i>
                View Report
            </button>

            <div class="confirmation-submit-actions">

                <!-- Cancel button -->
                <button
                    type="button"
                    class="btn btn-outline-secondary ncr-btn"
                    :disabled="busy"
                    @click="cancel"
                >
                    <i class="fas fa-times" aria-hidden="true"></i>
                    Cancel
                </button>

                <!-- Confirm button -->
                <button
                    type="button"
                    class="btn ncr-btn"
                    :class="confirmClass"
                    :disabled="busy"
                    @click="emit('confirm')"
                >
                    <i
                        :class="busy ? 'fas fa-spinner fa-spin' : 'fas fa-check-circle'"
                        aria-hidden="true"
                    ></i>
                    {{ busy ? 'Processing...' : confirmText }}
                </button>

            </div>
        </div>
    </dialog>
</template>

<style scoped>

/* Shared centered confirmation popup */
.ncr-confirmation {
    position: fixed;
    inset: 0;
    margin: auto;
    width: 540px;
    max-width: 90vw;
    max-height: 90vh;
    height: fit-content;
    overflow-y: auto;
    padding: 24px;
    border: none;
    border-radius: 12px;
    background-color: white;
    font-size: 16px;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2);
}

/* Darken the background */
.ncr-confirmation::backdrop {
    background-color: rgba(0, 0, 0, 0.5);
}

/* Popup heading and icon */
.ncr-confirmation h2 {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 22px;
    color: #173451;
    margin-bottom: 16px;
}

/* Align labels and provide more space for stage badges */
.confirmation-row {
    display: grid;
    grid-template-columns: 110px 1fr;
    align-items: center;
    gap: 8px;
}

.ncr-confirmation .badge {
    font-size: 12px;
    white-space: nowrap;
    padding: 6px 8px;
}

/* Responsive popup layout */
@media (max-width: 480px) {
    .confirmation-row {
        grid-template-columns: 1fr;
    }
}
/* Confirmation popup button layout */
.confirmation-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
}

.confirmation-submit-actions {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
    margin-left: auto;
}

/* Stack buttons on smaller screens */
@media (max-width: 576px) {
    .confirmation-actions {
        flex-direction: column;
        align-items: stretch;
    }

    .confirmation-submit-actions {
        width: 100%;
        margin-left: 0;
    }

    .confirmation-submit-actions .ncr-btn {
        flex: 1;
    }
}
</style>
