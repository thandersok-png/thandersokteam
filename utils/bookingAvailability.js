const HOUR_IN_MS = 60 * 60 * 1000;

const toDate = (value) => {
  if (value && typeof value.toDate === 'function') {
    return value.toDate();
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
};

const getBookingStartTime = (booking) => {
  const startAt = toDate(booking.startAt);
  if (startAt) return startAt;

  if (typeof booking.date !== 'string' || typeof booking.startTime !== 'string') {
    return null;
  }

  const dateMatch = booking.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = booking.startTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!dateMatch || !timeMatch) return null;

  const [, year, month, day] = dateMatch;
  const [, hour, minute, second = '0'] = timeMatch;
  const start = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  );
  if (Number.isNaN(start.getTime())) return null;

  const utcDate = start.toISOString().slice(0, 10);
  if (utcDate < booking.date) {
    start.setDate(start.getDate() + 1);
  } else if (utcDate > booking.date) {
    start.setDate(start.getDate() - 1);
  }
  return start;
};

const getBookingEndTime = (booking) => {
  const endTime = toDate(booking.endTime);
  if (endTime) return endTime;

  const startTime = getBookingStartTime(booking);
  const hours = Number(booking.hours);
  if (!startTime || !Number.isFinite(hours) || hours <= 0) return null;

  return new Date(startTime.getTime() + hours * HOUR_IN_MS);
};

const isBookingCurrentlyActive = (booking, now = new Date()) => {
  const startTime = getBookingStartTime(booking);
  const endTime = getBookingEndTime(booking);
  return Boolean(
    startTime &&
      endTime &&
      startTime.getTime() <= now.getTime() &&
      endTime.getTime() > now.getTime()
  );
};

module.exports = {
  getBookingStartTime,
  getBookingEndTime,
  isBookingCurrentlyActive,
};
