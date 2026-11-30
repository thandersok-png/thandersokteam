const parseTime = (value) => {
  if (typeof value !== 'string') return null;

  const match = value.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (!match) return null;

  return Number(match[1]) * 60 + Number(match[2]);
};

const getSpotOperatingHours = (spot) => {
  if (!spot || typeof spot !== 'object') return null;

  if (spot.startTime != null || spot.endTime != null) {
    const start = parseTime(spot.startTime);
    const end = parseTime(spot.endTime);
    return start == null || end == null ? null : { start, end };
  }

  if (spot.available == null || spot.available === '') {
    return { start: 9 * 60, end: 17 * 60 };
  }

  if (typeof spot.available !== 'string') return null;
  const match = spot.available.match(
    /^\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*$/
  );
  if (!match) return null;

  const start = parseTime(match[1]);
  const end = parseTime(match[2]);
  return start == null || end == null ? null : { start, end };
};

const isSpotWithinOperatingHours = (spot, date = new Date()) => {
  const hours = getSpotOperatingHours(spot);
  if (!hours || hours.start === hours.end) return false;

  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  if (hours.start < hours.end) {
    return currentMinutes >= hours.start && currentMinutes < hours.end;
  }

  return currentMinutes >= hours.start || currentMinutes < hours.end;
};

module.exports = {
  isSpotWithinOperatingHours,
};
