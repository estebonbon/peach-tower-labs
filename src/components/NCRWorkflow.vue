<script setup>
import { computed } from 'vue';

const props = defineProps({
    stage: {
        type: String,
        default: 'QI Review'
    },
    engineeringRequired: {
        type: [String, Boolean],
        default: ''
    }
});

// Define the NCR workflow stages.
const stages = [
    { label: 'Quality Inspection', icon: 'fas fa-clipboard-check' },
    { label: 'Engineering', icon: 'fas fa-cogs' },
    { label: 'Purchasing / Operations', icon: 'fas fa-boxes' },
    { label: 'Final Review', icon: 'fas fa-clipboard-list' },
    { label: 'Closed', icon: 'fas fa-check' }
];

// Match review and draft stages to the workflow.
const stageMap = {
    'QI Review': 0,
    'QI Started': 0,
    'Engineering Review': 1,
    'Engineering Draft': 1,
    'Start Engineering': 1,
    'Operations Review': 2,
    'Operations Draft': 2,
    'Final Review': 3,
    'Completed': 4
};

const currentStage = computed(() =>
    stageMap[props.stage] ?? 0
);

// Check whether Engineering is not required.
const skipEngineering = computed(() =>
    props.engineeringRequired === false ||
    String(props.engineeringRequired).toLowerCase() === 'no'
);

// Determine the appearance of each workflow stage.
function getStageState(index) {
    if (index === 1 && skipEngineering.value) {
        return 'skipped';
    }

    if (currentStage.value === 4 || index < currentStage.value) {
        return 'completed';
    }

    if (index === currentStage.value) {
        return 'current';
    }

    return 'pending';
}

function getStageLabel(index) {
    const labels = {
        completed: 'Completed',
        current: 'Current Stage',
        pending: 'Pending',
        skipped: 'Skipped'
    };

    return labels[getStageState(index)];
}
</script>
<template>
    <!-- Shared workflow progress indicator -->
    <nav class="ncr-workflow" aria-label="NCR workflow progress">

        <ol class="workflow-steps">

            <li
                v-for="(step, index) in stages"
                :key="step.label"
                class="workflow-step"
                :class="getStageState(index)"
                :aria-current="getStageState(index) === 'current'
                    ? 'step'
                    : undefined"
            >
                <div class="workflow-circle">
                    <i
                        :class="getStageState(index) === 'completed'
                            ? 'fas fa-check'
                            : getStageState(index) === 'skipped'
                                ? 'fas fa-minus'
                                : step.icon"
                        aria-hidden="true"
                    ></i>
                </div>

                <span class="workflow-label">
                    {{ step.label }}
                </span>

                <span class="workflow-status">
                    {{ getStageLabel(index) }}
                </span>
            </li>

        </ol>

    </nav>
</template>
<style scoped>

/* Shared NCR workflow layout */
.ncr-workflow {
    padding: 24px 12px;
    margin-bottom: 24px;
}

.workflow-steps {
    display: flex;
    list-style: none;
    padding: 0;
    margin: 0;
}

.workflow-step {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
}

/* Connecting line between stages */
.workflow-step:not(:last-child)::after {
    content: '';
    position: absolute;
    top: 21px;
    left: 50%;
    width: 100%;
    height: 4px;
    background-color: #dce3eb;
}

.workflow-circle {
    position: relative;
    z-index: 1;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: #e5e9ef;
    color: #748091;
    font-size: 18px;
    margin-bottom: 12px;
}

.workflow-label {
    font-size: 15px;
    font-weight: 600;
    color: #173451;
    padding: 0 6px;
}

.workflow-status {
    font-size: 13px;
    color: #64748b;
    margin-top: 4px;
}

/* Completed stage */
.completed .workflow-circle {
    background-color: #198754;
    color: white;
}

.completed .workflow-status {
    color: #198754;
}

.completed:not(:last-child)::after {
    background-color: #198754;
}

/* Current stage */
.current .workflow-circle {
    background-color: #173451;
    color: white;
    box-shadow: 0 0 0 6px rgba(23, 52, 81, 0.12);
}

.current .workflow-status {
    color: #173451;
    font-weight: 600;
}

/* Skipped Engineering stage */
.skipped .workflow-circle {
    background-color: #929ba5;
    color: white;
}

.skipped .workflow-status {
    color: #64748b;
}

/* Responsive workflow */
@media (max-width: 768px) {
    .workflow-circle {
        width: 34px;
        height: 34px;
        font-size: 14px;
    }

    .workflow-step:not(:last-child)::after {
        top: 15px;
    }

    .workflow-label {
        font-size: 11px;
        overflow-wrap: anywhere;
    }

    .workflow-status {
        font-size: 10px;
    }

    .ncr-workflow {
        padding: 16px 0;
    }
}

</style>