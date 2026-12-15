import { reactive } from 'vue';

export const EMPLOYEE_ROLES = [
    'Quality Inspector',
    'Engineering',
    'Purchasing / Operations',
    'Administrator'
];

const SESSION_STORAGE_KEY = 'crossfire-demo-employee-session';

function readEmployeeSession() {
    const storedSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!storedSession) {
        return { name: '', role: '' };
    }

    try {
        const session = JSON.parse(storedSession);
        if (
            session &&
            typeof session === 'object' &&
            typeof session.name === 'string' &&
            typeof session.role === 'string' &&
            EMPLOYEE_ROLES.includes(session.role)
        ) {
            return { name: session.name, role: session.role };
        }
    } catch (error) {
        if (!(error instanceof SyntaxError)) {
            throw error;
        }
    }

    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    return { name: '', role: '' };
}

export const employeeSession = reactive(readEmployeeSession());

export function startEmployeeSession(name, role) {
    const session = { name: name.trim(), role };
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    Object.assign(employeeSession, session);
}

export function endEmployeeSession() {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    Object.assign(employeeSession, { name: '', role: '' });
}
