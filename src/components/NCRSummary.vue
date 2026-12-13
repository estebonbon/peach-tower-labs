<script setup>
import { computed } from 'vue';

const props = defineProps({
    ncr: {
        type: Object,
        required: true
    }
});

// Support both nested and older flat NCR records.
const inspector = computed(() =>
    props.ncr.qualityInspector || {}
);

// Retrieve information from either database structure.
function getValue(field) {
    return inspector.value[field] ?? props.ncr[field] ?? 'N/A';
}

// Calculate the percentage of defective items.
const defectivePercentage = computed(() => {
    const received = Number(getValue('quantityReceived'));
    const defective = Number(getValue('quantityDefective'));

    if (!Number.isFinite(received) ||
        !Number.isFinite(defective) ||
        received <= 0 || defective < 0) {
        return 'N/A';
    }

    return `${((defective / received) * 100).toFixed(1)}%`;
});

// Format the engineering requirement.
const engineeringRequired = computed(() => {
    const value = String(getValue('engineeringRequired')).toLowerCase();

    if (value === 'yes' || value === 'true') return 'Yes';
    if (value === 'no' || value === 'false') return 'No';

    return 'N/A';
});
</script>
<template>
    <!-- Compact, collapsible NCR information summary -->
    <details class="ncr-summary mb-4">

        <!-- Always visible summary heading -->
        <summary class="ncr-summary-heading">

            <i
                class="fas fa-clipboard-list summary-icon"
                aria-hidden="true"
            ></i>

            <div class="summary-heading-text">
                <h2>NCR Summary — {{ ncr.ncrNumber }}</h2>

                <span class="summary-subtitle">
                    {{ getValue('supplier') }}
                    · SAP {{ getValue('productId') }}
                </span>
            </div>

            <span
                class="badge"
                :class="ncr.status === 'Active'
                    ? 'bg-success'
                    : 'bg-secondary'"
            >
                {{ ncr.status }}
            </span>

            <i
                class="fas fa-chevron-down summary-arrow"
                aria-hidden="true"
            ></i>

        </summary>

        <!-- Additional information shown when expanded -->
        <div class="ncr-summary-content">

            <div class="row g-3">

                <div class="col-12 col-md-6">
                    <span class="summary-label">Product</span>
                    <strong>{{ getValue('itemDescription') }}</strong>
                </div>

                <div class="col-12 col-md-6">
                    <span class="summary-label">Engineering Required</span>
                    <strong>{{ engineeringRequired }}</strong>
                </div>

                <div class="col-6 col-md-3">
                    <span class="summary-label">Quantity Received</span>
                    <strong>{{ getValue('quantityReceived') }}</strong>
                </div>

                <div class="col-6 col-md-3">
                    <span class="summary-label">Quantity Defective</span>
                    <strong>{{ getValue('quantityDefective') }}</strong>
                </div>

                <div class="col-12 col-md-6">
                    <span class="summary-label">Defective Percentage</span>
                    <strong>{{ defectivePercentage }}</strong>
                </div>

            </div>

            <!-- Original defect description -->
            <div class="summary-defect">
                <span class="summary-label">Defect Description</span>
                <p class="mb-0">{{ getValue('defectDescription') }}</p>
            </div>

        </div>

    </details>
</template>
<style scoped>

/* Compact NCR summary card */
.ncr-summary {
    background-color: #f5f7fa;
    border: 1px solid #dce4ed;
    border-radius: 10px;
    color: #173451;
}

/* Clickable summary heading */
.ncr-summary-heading {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 18px;
    cursor: pointer;
    list-style: none;
}

/* Hide the default browser arrow */
.ncr-summary-heading::-webkit-details-marker {
    display: none;
}

.ncr-summary-heading:hover {
    background-color: #e8eef5;
    border-radius: 10px;
}

.summary-icon {
    font-size: 22px;
}

.summary-heading-text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
}

.summary-heading-text h2 {
    font-size: 17px;
    font-weight: 600;
    margin: 0 0 4px;
    color: #173451;
}

.summary-subtitle {
    font-size: 14px;
    color: #64748b;
}

/* Rotate the arrow when expanded */
.summary-arrow {
    font-size: 14px;
    transition: transform 0.2s ease;
}

.ncr-summary[open] .summary-arrow {
    transform: rotate(180deg);
}

/* Expanded summary information */
.ncr-summary-content {
    padding: 16px 18px;
    border-top: 1px solid #dce4ed;
    font-size: 15px;
}

.summary-label {
    display: block;
    font-size: 13px;
    color: #64748b;
    margin-bottom: 4px;
}

.summary-defect {
    border-top: 1px solid #dce4ed;
    padding-top: 12px;
    margin-top: 16px;
    overflow-wrap: anywhere;
}

/* Keyboard accessibility */
.ncr-summary-heading:focus-visible {
    outline: 2px solid #173451;
    outline-offset: 3px;
    border-radius: 10px;
}

/* Mobile layout */
@media (max-width: 576px) {
    .ncr-summary-heading {
        padding: 12px;
        gap: 10px;
    }

    .summary-heading-text h2 {
        font-size: 14px;
    }

    .summary-subtitle {
        font-size: 12px;
    }

    .summary-icon {
        font-size: 18px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .summary-arrow {
        transition: none;
    }
}

</style>