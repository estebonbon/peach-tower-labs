<script setup>
defineProps({
    includeValidationErrors: {
        type: Boolean,
        default: false
    }
});

defineEmits(['load', 'update:includeValidationErrors']);
</script>

<template>
    <div class="demo-data-controls">
        <button type="button" class="btn btn-outline-primary" @click="$emit('load')">
            Load Demo Data
        </button>
        <label class="demo-validation-toggle">
            <input
                type="checkbox"
                :checked="includeValidationErrors"
                @change="$emit('update:includeValidationErrors', $event.target.checked)"
            >
            <span class="demo-validation-toggle__radio" aria-hidden="true"></span>
            <span>Include Validation Errors</span>
        </label>
    </div>
</template>

<style scoped>
.demo-data-controls {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    width: max-content;
    max-width: 100%;
}

.demo-validation-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    color: #40546b;
    cursor: pointer;
    font-weight: 500;
    margin: 0;
}

.demo-validation-toggle input {
    position: absolute;
    opacity: 0;
}

.demo-validation-toggle__radio {
    position: relative;
    width: 18px;
    height: 18px;
    flex: 0 0 18px;
    border: 2px solid #6c757d;
    border-radius: 50%;
}

.demo-validation-toggle input:checked + .demo-validation-toggle__radio {
    border-color: #0d6efd;
}

.demo-validation-toggle input:checked + .demo-validation-toggle__radio::after {
    position: absolute;
    inset: 3px;
    border-radius: 50%;
    background: #0d6efd;
    content: '';
}

.demo-validation-toggle input:focus-visible + .demo-validation-toggle__radio {
    outline: 2px solid #0d6efd;
    outline-offset: 2px;
}
</style>
