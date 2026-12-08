<script setup>
import { computed } from 'vue';

const props = defineProps({
    stage: {
        type: String,
        default: ''
    },
    engineeringRequired: {
        type: String,
        default: ''
    }
});

const colors = {
    completed: '#50D45E',
    current: '#B1E1C5',
    pending: '#E5E8EA'
};

const isCompleted = computed(() => props.stage === 'Completed');
const statusLabel = computed(() => isCompleted.value ? 'Closed' : 'Active');

const segmentColors = computed(() => {
    const stage = props.stage;

    if (stage === 'Completed') {
        return [colors.completed, colors.completed, colors.completed, colors.completed];
    }

    if (stage === 'Final Review') {
        return [colors.completed, colors.completed, colors.completed, colors.current];
    }

    if (stage === 'Operations Review' || stage === 'Operations Draft') {
        return [colors.completed, colors.completed, colors.current, colors.pending];
    }

    if (stage === 'Engineering Review' || stage === 'Engineering Draft' || stage === 'Start Engineering') {
        return [colors.completed, colors.current, colors.pending, colors.pending];
    }

    if (stage === 'QI Review' || stage === 'QI Started' || stage === 'Quality Review') {
        return [colors.current, colors.pending, colors.pending, colors.pending];
    }

    return [colors.pending, colors.pending, colors.pending, colors.pending];
});

const stageLabel = computed(() => props.stage || 'Unknown stage');
const accessibleDescription = computed(() => (
    `${statusLabel.value} NCR at ${stageLabel.value}. ` +
    `Quality Inspector ${segmentColors.value[0] === colors.completed ? 'complete' : 'in progress'}, ` +
    `Engineering ${props.engineeringRequired === 'no' && (props.stage === 'QI Review' || props.stage === 'QI Started') ? 'not required' : segmentColors.value[1] === colors.completed ? 'complete' : segmentColors.value[1] === colors.current ? 'in progress' : 'pending'}, ` +
    `Operations ${segmentColors.value[2] === colors.completed ? 'complete' : segmentColors.value[2] === colors.current ? 'in progress' : 'pending'}, ` +
    `Final Review ${segmentColors.value[3] === colors.completed ? 'complete' : segmentColors.value[3] === colors.current ? 'in progress' : 'pending'}.`
));

const segments = [
    { key: 'qi', path: 'M 45.01 8.39 A 32 32 0 0 1 71.61 34.99' },
    { key: 'engineering', path: 'M 71.61 45.01 A 32 32 0 0 1 45.01 71.61' },
    { key: 'operations', path: 'M 34.99 71.61 A 32 32 0 0 1 8.39 45.01' },
    { key: 'final', path: 'M 8.39 34.99 A 32 32 0 0 1 34.99 8.39' }
];
</script>

<template>
    <div class="ncr-progress">
        <svg
            class="ncr-progress__circle"
            viewBox="0 0 80 80"
            role="img"
            :aria-label="accessibleDescription"
        >
            <path
                v-for="(segment, index) in segments"
                :key="segment.key"
                :d="segment.path"
                fill="none"
                :stroke="segmentColors[index]"
                stroke-width="7"
                stroke-linecap="round"
            />
            <path
                v-if="isCompleted"
                class="ncr-progress__check"
                d="M 31 40.5 L 37.5 47 L 50 34.5"
                fill="none"
                stroke="#50D45E"
                stroke-width="4"
                stroke-linecap="round"
                stroke-linejoin="round"
            />
        </svg>
        <span class="ncr-progress__label">{{ statusLabel }}</span>
    </div>
</template>

<style scoped>
.ncr-progress {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 64px;
}

.ncr-progress__circle {
    display: block;
    width: 48px;
    height: 48px;
    flex: 0 0 auto;
}

.ncr-progress__label {
    color: #198754;
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1.1;
    text-align: center;
}

@media (max-width: 576px) {
    .ncr-progress__circle {
        width: 44px;
        height: 44px;
    }
}
</style>
