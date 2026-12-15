<script setup>
defineProps({
    modelValue: Boolean,

    allowContact: {
        type: Boolean,
        default: true
    },

    error: {
        type: String,
        default: ''
    },

    message: {
        type: String,
        default: ''
    },

    confirmationText: {
        type: String,
        default: 'I confirm that I have reviewed the information and that this review is accurate.'
    }
});

defineEmits([
    'update:modelValue',
    'update:allowContact'
]);
</script>

<template>
    <!-- Shared confirmation section for all NCR forms -->
    <div class="ncr-confirmation-group">

        <!-- Required review accuracy confirmation -->
        <div class="form-check">
            <input
                id="reviewConfirmed"
                type="checkbox"
                class="form-check-input"
                :class="{ 'is-invalid': error }"
                :checked="modelValue"
                :aria-invalid="!!error"
                :aria-describedby="error ? 'confirmationError' : undefined"
                required
                @change="$emit('update:modelValue', $event.target.checked)"
            />

            <label
                for="reviewConfirmed"
                class="form-check-label"
            >
                {{ confirmationText }}
                <span class="required">*</span>
            </label>

            <div
                v-if="error"
                id="confirmationError"
                class="invalid-feedback d-block"
                role="alert"
            >
                {{ error }}
            </div>
        </div>

        <!-- Optional contact confirmation -->
        <div class="form-check mt-2">
            <input
                id="allowContact"
                type="checkbox"
                class="form-check-input"
                :checked="allowContact"
                @change="$emit('update:allowContact', $event.target.checked)"
            />

            <label
                for="allowContact"
                class="form-check-label"
            >
                I may be contacted if additional information
                or clarification is required.
            </label>
        </div>

        <!-- Automatic email notification information -->
        <div v-if="message" class="notification-info">
            <i class="fas fa-envelope" aria-hidden="true"></i>
            <span>{{ message }}</span>
        </div>

    </div>
</template>

<style scoped>
.form-check-label {
    color: #173451;
    cursor: pointer;
}

.form-check-input {
    cursor: pointer;
}

.form-check-input:checked {
    background-color: #173451;
    border-color: #173451;
}

.notification-info {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    border-top: 1px solid #dce4ed;
    padding-top: 12px;
    margin-top: 14px;
    color: #64748b;
    font-size: 14px;
}

.notification-info i {
    margin-top: 3px;
}

.required {
    color: #dc3545;
}
.ncr-confirmation-group {
    width: 100%;
    min-width: 0;
}

.form-check {
    display: flex;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 8px;
    padding-left: 0;
}

.form-check-input {
    flex-shrink: 0;
    margin-left: 0;
    margin-top: 5px;
}

.form-check-label {
    flex: 1;
    min-width: 0;
    white-space: normal;
    overflow-wrap: break-word;
    line-height: 1.5;
}

.invalid-feedback {
    width: 100%;
}

.notification-info span {
    min-width: 0;
    white-space: normal;
    overflow-wrap: break-word;
}

.notification-info i {
    flex-shrink: 0;
}
@media (max-width: 576px) {
    .ncr-confirmation-group {
        padding: 14px;
    }

    .form-check-label {
        font-size: 15px;
    }

    .notification-info {
        font-size: 13px;
    }
}
</style>