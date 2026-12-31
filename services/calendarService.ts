import { TransitionStatus, AppTranslations } from '../types';
import { TARGET_DATE_UTC } from '../constants';

export const downloadCalendarEvent = (status: TransitionStatus, t?: AppTranslations) => {
  const arrivalTime = TARGET_DATE_UTC - status.offset * 60 * 1000;

  const startDate = new Date(arrivalTime);
  const endDate = new Date(arrivalTime + 60 * 60 * 1000);

  const formatDate = (date: Date) => {
    return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const now = new Date();
  const title = (t?.calendarEventTitle || 'New Year 2027 in {country}').replace('{country}', status.country);
  const description = (t?.calendarEventDesc || 'Celebrate the arrival of 2027 in {country}! (Timezone: {zone})')
    .replace('{country}', status.country)
    .replace('{zone}', status.zone);

  const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Global Horizons//2027 Tracker//EN
CALSCALE:GREGORIAN
METHOD:PUBLISH
BEGIN:VEVENT
UID:${Date.now()}@2027tracker.app
DTSTAMP:${formatDate(now)}
DTSTART:${formatDate(startDate)}
DTEND:${formatDate(endDate)}
SUMMARY:${title}
DESCRIPTION:${description}
LOCATION:${status.country}
STATUS:CONFIRMED
SEQUENCE:0
END:VEVENT
END:VCALENDAR`;

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `new_year_2027_${status.rawCountry.replace(/\s+/g, '_').toLowerCase()}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};
