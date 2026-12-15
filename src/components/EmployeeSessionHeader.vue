<script setup>
import { useRouter } from 'vue-router';
import { employeeSession, endEmployeeSession } from '../functions/employeeSession.js';

const router = useRouter();

async function signOut() {
    endEmployeeSession();
    await router.push({ name: 'home' });
}
</script>

<template>
    <div v-if="employeeSession.name" class="employee-session-header">
        <span class="employee-profile-icon" aria-hidden="true">
            <i class="fas fa-user"></i>
        </span>
        <span class="employee-session-copy">
            <strong>{{ employeeSession.name }}</strong>
            <span>Logged in as {{ employeeSession.role }}</span>
        </span>
        <button class="employee-sign-out" type="button" @click="signOut">
            <i class="fas fa-right-from-bracket" aria-hidden="true"></i>
            <span>Sign Out</span>
        </button>
    </div>
</template>

<style scoped>
.employee-session-header {
    align-items: center;
    color: #263d54;
    display: flex;
    gap: 10px;
    max-width: 390px;
}

.employee-profile-icon {
    align-items: center;
    background: #dce7f0;
    border-radius: 50%;
    color: #173451;
    display: inline-flex;
    flex: 0 0 38px;
    height: 38px;
    justify-content: center;
}

.employee-session-copy {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    font-size: 0.78rem;
    line-height: 1.35;
    min-width: 0;
}

.employee-session-copy strong {
    color: #173451;
    font-size: 0.9rem;
    overflow-wrap: anywhere;
}

.employee-sign-out {
    align-items: center;
    background: transparent;
    border: 1px solid #bdc9d4;
    border-radius: 7px;
    color: #173451;
    display: inline-flex;
    flex: 0 0 auto;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    gap: 7px;
    padding: 8px 10px;
}

.employee-sign-out:hover {
    background: #fff;
}

.employee-sign-out:focus-visible {
    outline: 2px solid #173451;
    outline-offset: 2px;
}

:global(.form-header:has(.employee-session-header)),
:global(.form-header-home:has(.employee-session-header)) {
    position: relative;
    padding-right: 390px;
}

.employee-session-header {
    position: absolute;
    right: 22px;
    top: 18px;
}

@media (max-width: 900px) {
    :global(.form-header:has(.employee-session-header)),
    :global(.form-header-home:has(.employee-session-header)) {
        padding-right: 18px;
    }

    .employee-session-header {
        justify-content: flex-start;
        margin-top: 16px;
        position: static;
    }
}

@media (max-width: 480px) {
    .employee-session-header {
        align-items: flex-start;
        flex-wrap: wrap;
    }
}
</style>
