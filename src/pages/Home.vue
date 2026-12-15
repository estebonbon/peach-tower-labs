<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useToast } from 'vue-toastification';
import EmployeeSessionHeader from '../components/EmployeeSessionHeader.vue';
import { EMPLOYEE_ROLES, startEmployeeSession } from '../functions/employeeSession.js';

const router = useRouter();
const toast = useToast();
const employeeName = ref('');
const employeeRole = ref('');
const password = ref('');
const passwordVisible = ref(false);
const loginSuccessful = ref(false);

function signIn() {
    try {
        startEmployeeSession(employeeName.value, employeeRole.value);
        password.value = '';
        loginSuccessful.value = true;
    } catch (error) {
        console.error('Could not save the demonstration login session:', error);
        toast.error('Could not start the demonstration session.');
    }
}

async function continueToNcrLog() {
    loginSuccessful.value = false;
    await router.push({ name: 'ncr-log' });
}
</script>

<template>
    <main class="home-page">
        <header class="form-header home-page-header">
            <div class="header-content">
                <span class="header-extra">QUALITY MANAGEMENT NCR</span>
                <h1 class="h2 mb-2">Home</h1>
                <p class="text-secondary mb-0">
                    Welcome to the NCR management system.
                </p>
            </div>
            <EmployeeSessionHeader />
        </header>

        <div class="home-layout">
            <section class="home-overview" aria-labelledby="welcome-heading">
                <div class="home-photo-wrap">
                    <img
                        class="home-industrial-photo"
                        src="/images/crossfire-employee.png"
                        alt="Employee wearing safety equipment and reviewing a tablet"
                    >
                </div>

                <div class="home-overview-copy">
                    <h2 id="welcome-heading">Welcome to CrossFire Canada</h2>
                    <p>
                        Manage non-conformance reports from initial inspection to final resolution.
                    </p>

                    <ul class="home-workflow-list">
                        <li>
                            <span class="home-workflow-icon"><i class="fas fa-magnifying-glass-chart" aria-hidden="true"></i></span>
                            <span>Quality Inspection</span>
                        </li>
                        <li>
                            <span class="home-workflow-icon"><i class="fas fa-compass-drafting" aria-hidden="true"></i></span>
                            <span>Engineering Review</span>
                        </li>
                        <li>
                            <span class="home-workflow-icon"><i class="fas fa-boxes-stacked" aria-hidden="true"></i></span>
                            <span>Purchasing &amp; Operations</span>
                        </li>
                        <li>
                            <span class="home-workflow-icon"><i class="fas fa-clipboard-check" aria-hidden="true"></i></span>
                            <span>Final Quality Review</span>
                        </li>
                    </ul>
                </div>
            </section>

            <section class="employee-login-card" aria-labelledby="employee-login-heading">
                <div class="login-icon" aria-hidden="true">
                    <i class="fas fa-user"></i>
                </div>
                <h2 id="employee-login-heading">Employee Login</h2>
                <p class="login-intro">Sign in to continue to the NCR workspace.</p>

                <form class="employee-login-form" @submit.prevent="signIn">
                    <div class="login-field">
                        <label for="employeeName" class="form-label">Employee Name</label>
                        <input
                            id="employeeName"
                            v-model="employeeName"
                            class="form-control"
                            type="text"
                            name="employeeName"
                            autocomplete="name"
                            placeholder="Enter your name"
                            required
                        >
                    </div>

                    <div class="login-field">
                        <label for="employeeRole" class="form-label">Signing in as</label>
                        <select
                            id="employeeRole"
                            v-model="employeeRole"
                            class="form-select"
                            name="employeeRole"
                            required
                        >
                            <option value="" disabled>Select role</option>
                            <option v-for="role in EMPLOYEE_ROLES" :key="role" :value="role">
                                {{ role }}
                            </option>
                        </select>
                    </div>

                    <div class="login-field">
                        <label for="employeePassword" class="form-label">Password</label>
                        <div class="password-input-wrap">
                            <input
                                id="employeePassword"
                                v-model="password"
                                class="form-control"
                                :type="passwordVisible ? 'text' : 'password'"
                                name="password"
                                autocomplete="current-password"
                                placeholder="Enter your password"
                                required
                            >
                            <button
                                class="password-visibility-button"
                                type="button"
                                :aria-label="passwordVisible ? 'Hide password' : 'Show password'"
                                :aria-pressed="passwordVisible"
                                @click="passwordVisible = !passwordVisible"
                            >
                                <i :class="passwordVisible ? 'fas fa-eye-slash' : 'fas fa-eye'" aria-hidden="true"></i>
                            </button>
                        </div>
                    </div>

                    <button class="employee-sign-in-button" type="submit">
                        <i class="fas fa-right-to-bracket" aria-hidden="true"></i>
                        Sign In
                    </button>
                    <p class="login-demo-note">
                        Demonstration sign-in only. Any name and password will work.
                    </p>
                </form>
            </section>
        </div>

        <div
            v-if="loginSuccessful"
            class="login-success-backdrop"
            role="presentation"
            @click.self="continueToNcrLog"
        >
            <section
                class="login-success-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="login-success-title"
                aria-describedby="login-success-message"
            >
                <div class="login-success-icon" aria-hidden="true">
                    <i class="fas fa-check"></i>
                </div>
                <h2 id="login-success-title">Login Successful</h2>
                <p id="login-success-message">
                    You are now logged in as {{ employeeRole }}.
                </p>
                <button class="employee-sign-in-button" type="button" @click="continueToNcrLog">
                    Continue
                </button>
            </section>
        </div>
    </main>
</template>

<style scoped>
.home-page {
    display: flex;
    flex-direction: column;
    height: calc(100dvh - 64px);
    margin: 0 auto;
    min-height: 0;
    max-width: 1500px;
    padding: 8px;
}

.home-page-header {
    align-items: center;
    display: flex;
    flex: 0 0 auto;
    justify-content: space-between;
    margin-bottom: 16px;
    min-height: 104px;
    padding: 14px 20px;
}

.home-page-header :deep(.header-extra) {
    font-size: 0.72rem;
    margin-bottom: 4px;
}

.home-page-header h1 {
    font-size: 1.75rem;
    margin: 0 0 3px;
}

.home-page-header p {
    font-size: 0.9rem;
    line-height: 1.4;
}

.home-layout {
    align-items: stretch;
    display: grid;
    flex: 1 1 auto;
    gap: 20px;
    grid-template-columns: minmax(0, 1fr) minmax(320px, 0.95fr);
    min-height: 0;
}

.home-overview {
    display: flex;
    flex-direction: column;
    min-width: 0;
}

.home-photo-wrap {
    border-radius: 14px;
    flex: 0 1 36%;
    height: 36%;
    max-height: 250px;
    min-height: 150px;
    overflow: hidden;
    position: relative;
}

.home-industrial-photo {
    height: 100%;
    object-fit: cover;
    object-position: center 42%;
    width: 100%;
}

.home-overview-copy {
    padding: 14px 0 0;
}

.home-overview-copy h2 {
    color: #173451;
    font-size: clamp(1.35rem, 2vw, 1.8rem);
    font-weight: 700;
    line-height: 1.25;
    margin-bottom: 8px;
}

.home-overview-copy > p {
    color: #526174;
    font-size: 0.92rem;
    line-height: 1.45;
    margin: 0;
    max-width: 540px;
}

.home-workflow-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    list-style: none;
    margin: 12px 0 0;
    padding: 0;
}

.home-workflow-list li {
    align-items: center;
    color: #263d54;
    display: flex;
    font-size: 0.88rem;
    gap: 10px;
    min-height: 34px;
    padding: 3px 1px;
}

.home-workflow-icon {
    align-items: center;
    color: #173451;
    display: inline-flex;
    flex: 0 0 20px;
    height: 22px;
    justify-content: center;
}

.employee-login-card {
    align-self: stretch;
    background: #f3f4f6;
    border: 1px solid #e1e6eb;
    border-radius: 14px;
    box-shadow: 0 8px 22px rgba(23, 52, 81, 0.06);
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: clamp(18px, 2vh, 26px) clamp(18px, 2vw, 28px);
    width: 100%;
}

.login-icon,
.login-success-icon {
    align-items: center;
    background: #e1eaf2;
    border-radius: 50%;
    color: #173451;
    display: flex;
    height: 52px;
    justify-content: center;
    margin: 0 auto 10px;
    width: 52px;
}

.login-icon {
    font-size: 1.25rem;
}

.employee-login-card h2 {
    color: #173451;
    font-size: 1.45rem;
    font-weight: 700;
    margin: 0;
    text-align: center;
}

.login-intro {
    color: #697887;
    font-size: 0.88rem;
    margin: 5px 0 15px;
    text-align: center;
}

.employee-login-form {
    display: flex;
    flex-direction: column;
    gap: 11px;
}

.login-field .form-label {
    color: #263d54;
    font-size: 0.88rem;
    font-weight: 500;
    margin-bottom: 5px;
}

.login-field .form-control,
.login-field .form-select {
    background-color: #fff;
    border-color: #cbd4dd;
    border-radius: 8px;
    font-size: 1rem;
    min-height: 42px;
}

.password-input-wrap {
    position: relative;
}

.password-input-wrap .form-control {
    padding-right: 48px;
}

.password-visibility-button {
    align-items: center;
    background: transparent;
    border: 0;
    color: #52677f;
    display: inline-flex;
    height: 38px;
    justify-content: center;
    position: absolute;
    right: 3px;
    top: 2px;
    width: 42px;
}

.password-visibility-button:focus-visible {
    border-radius: 6px;
    outline: 2px solid #173451;
}

.employee-sign-in-button {
    align-items: center;
    background: #173451;
    border: 1px solid #173451;
    border-radius: 8px;
    color: #fff;
    display: inline-flex;
    font: inherit;
    font-size: 1rem;
    font-weight: 700;
    gap: 9px;
    justify-content: center;
    min-height: 44px;
    padding: 9px 16px;
    transition: background-color 0.18s ease, border-color 0.18s ease;
    width: 100%;
}

.employee-sign-in-button:hover {
    background: #285779;
    border-color: #285779;
}

.employee-sign-in-button:focus-visible {
    outline: 3px solid rgba(23, 52, 81, 0.35);
    outline-offset: 3px;
}

.login-demo-note {
    color: #71808e;
    font-size: 0.73rem;
    line-height: 1.4;
    margin: -3px 0 0;
    text-align: center;
}

.login-success-backdrop {
    align-items: center;
    background: rgba(15, 33, 50, 0.55);
    display: flex;
    inset: 0;
    justify-content: center;
    padding: 20px;
    position: fixed;
    z-index: 1200;
}

.login-success-dialog {
    background: #fff;
    border-radius: 16px;
    box-shadow: 0 24px 60px rgba(10, 28, 44, 0.25);
    max-width: 440px;
    padding: 34px;
    text-align: center;
    width: 100%;
}

.login-success-icon {
    background: #e4f3e8;
    color: #278044;
    font-size: 1.4rem;
}

.login-success-dialog h2 {
    color: #173451;
    font-size: 1.6rem;
    font-weight: 700;
    margin: 0 0 10px;
}

.login-success-dialog p {
    color: #526174;
    margin: 0 0 24px;
}

@media (max-width: 1050px) {
    .home-layout {
        gap: 16px;
        grid-template-columns: minmax(0, 0.95fr) minmax(300px, 1.05fr);
    }
}

@media (max-width: 800px) {
    .home-page {
        height: auto;
        min-height: calc(100dvh - 90px);
    }

    .home-layout {
        flex: 0 0 auto;
        grid-template-columns: 1fr;
    }

    .home-photo-wrap {
        flex-basis: auto;
        height: clamp(210px, 42vw, 300px);
    }

    .employee-login-card {
        align-self: stretch;
        max-width: none;
    }

    .home-page-header {
        align-items: flex-start;
        flex-direction: column;
        gap: 8px;
    }
}

@media (max-width: 520px) {
    .home-page {
        padding: 0;
    }

    .employee-login-card {
        padding: 24px 18px;
    }
}

@media (min-width: 801px) and (max-height: 820px) {
    .home-page-header {
        margin-bottom: 12px;
        min-height: 88px;
        padding: 10px 18px;
    }

    .home-page-header h1 {
        font-size: 1.55rem;
    }

    .home-photo-wrap {
        flex-basis: 34%;
        height: 34%;
        min-height: 130px;
    }

    .home-overview-copy {
        padding-top: 10px;
    }

    .home-workflow-list {
        gap: 1px;
        margin-top: 8px;
    }

    .home-workflow-list li {
        min-height: 30px;
    }

    .employee-login-card {
        padding-bottom: 14px;
        padding-top: 14px;
    }

    .login-icon,
    .login-success-icon {
        height: 44px;
        margin-bottom: 7px;
        width: 44px;
    }

    .login-intro {
        margin-bottom: 10px;
    }

    .employee-login-form {
        gap: 8px;
    }
}
</style>
