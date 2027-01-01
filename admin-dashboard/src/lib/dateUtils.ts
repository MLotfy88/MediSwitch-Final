/**
 * Date utility functions for the admin dashboard
 * Handles various date formats from API (Unix timestamps, ISO strings, etc.)
 */

/**
 * Safely parse and format a date from various input formats
 * @param dateInput - Can be Unix timestamp, ISO string, or Date object
 * @param options - Intl.DateTimeFormatOptions for formatting
 * @returns Formatted date string or fallback
 */
export function formatDate(
    dateInput: number | string | Date | null | undefined,
    options: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    },
    fallback: string = 'N/A'
): string {
    if (!dateInput) return fallback;

    try {
        let date: Date;

        if (typeof dateInput === 'number') {
            // Handle Unix timestamp (seconds or milliseconds)
            // If number is less than 10 billion, assume seconds
            const timestamp = dateInput < 10000000000 ? dateInput * 1000 : dateInput;
            date = new Date(timestamp);
        } else if (typeof dateInput === 'string') {
            // Handle ISO string or other parseable formats
            date = new Date(dateInput);
        } else {
            // Already a Date object
            date = dateInput;
        }

        // Check if date is valid
        if (isNaN(date.getTime())) {
            console.warn(`Invalid date: ${dateInput}`);
            return fallback;
        }

        return new Intl.DateTimeFormat('en-US', options).format(date);
    } catch (error) {
        console.error(`Error parsing date: ${dateInput}`, error);
        return fallback;
    }
}

/**
 * Format date with time
 */
export function formatDateTime(
    dateInput: number | string | Date | null | undefined,
    fallback: string = 'N/A'
): string {
    return formatDate(
        dateInput,
        {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        },
        fallback
    );
}

/**
 * Format date as relative time (e.g., "2 days ago")
 */
export function formatRelativeTime(
    dateInput: number | string | Date | null | undefined,
    fallback: string = 'N/A'
): string {
    if (!dateInput) return fallback;

    try {
        let date: Date;

        if (typeof dateInput === 'number') {
            const timestamp = dateInput < 10000000000 ? dateInput * 1000 : dateInput;
            date = new Date(timestamp);
        } else if (typeof dateInput === 'string') {
            date = new Date(dateInput);
        } else {
            date = dateInput;
        }

        if (isNaN(date.getTime())) {
            return fallback;
        }

        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffSec = Math.floor(diffMs / 1000);
        const diffMin = Math.floor(diffSec / 60);
        const diffHour = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHour / 24);

        if (diffDay > 30) {
            return formatDate(date);
        } else if (diffDay > 0) {
            return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`;
        } else if (diffHour > 0) {
            return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`;
        } else if (diffMin > 0) {
            return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`;
        } else {
            return 'Just now';
        }
    } catch (error) {
        console.error(`Error formatting relative time: ${dateInput}`, error);
        return fallback;
    }
}

/**
 * Format date for ISO 8601 (API submission)
 */
export function toISOString(
    dateInput: number | string | Date | null | undefined
): string | null {
    if (!dateInput) return null;

    try {
        let date: Date;

        if (typeof dateInput === 'number') {
            const timestamp = dateInput < 10000000000 ? dateInput * 1000 : dateInput;
            date = new Date(timestamp);
        } else if (typeof dateInput === 'string') {
            date = new Date(dateInput);
        } else {
            date = dateInput;
        }

        if (isNaN(date.getTime())) {
            return null;
        }

        return date.toISOString();
    } catch (error) {
        console.error(`Error converting to ISO string: ${dateInput}`, error);
        return null;
    }
}

/**
 * Check if a date is valid
 */
export function isValidDate(
    dateInput: number | string | Date | null | undefined
): boolean {
    if (!dateInput) return false;

    try {
        let date: Date;

        if (typeof dateInput === 'number') {
            const timestamp = dateInput < 10000000000 ? dateInput * 1000 : dateInput;
            date = new Date(timestamp);
        } else if (typeof dateInput === 'string') {
            date = new Date(dateInput);
        } else {
            date = dateInput;
        }

        return !isNaN(date.getTime());
    } catch {
        return false;
    }
}

/**
 * Format date as dd/mm/yyyy
 */
export function formatStandardDate(
    dateInput: number | string | Date | null | undefined,
    fallback: string = 'N/A'
): string {
    if (!dateInput) return fallback;

    try {
        let date: Date;

        if (typeof dateInput === 'number') {
            const timestamp = dateInput < 10000000000 ? dateInput * 1000 : dateInput;
            date = new Date(timestamp);
        } else if (typeof dateInput === 'string') {
            date = new Date(dateInput);
        } else {
            date = dateInput;
        }

        if (isNaN(date.getTime())) {
            return fallback;
        }

        return new Intl.DateTimeFormat('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }).format(date);
    } catch (error) {
        console.error(`Error formatting standard date: ${dateInput}`, error);
        return fallback;
    }
}

