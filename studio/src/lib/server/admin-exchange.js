const TEXT_FIELDS = {
  title: { maxLength: 120, required: true },
  artist_name: { maxLength: 120, required: true },
  description: { maxLength: 1000 },
  drop_description: { maxLength: 400 },
  genre: { maxLength: 80 },
  year: { maxLength: 10 },
  location: { maxLength: 120 },
  edition_type: { maxLength: 80, required: true },
  edition_name: { maxLength: 100 },
};

export function validateAdminExchangePatch(values, { acquiredCount = 0 } = {}) {
  const patch = {};
  for (const [name, rules] of Object.entries(TEXT_FIELDS)) {
    const value = String(values[name] ?? '').trim();
    const label = name.replaceAll('_', ' ');
    if (rules.required && !value) return { error: `${label} is required.` };
    if (value.length > rules.maxLength) {
      return { error: `${label} must be ${rules.maxLength} characters or fewer.` };
    }
    patch[name] = value || null;
  }

  const rawPrice = String(values.price ?? '').trim();
  const price = Number(rawPrice);
  if (!rawPrice || !Number.isFinite(price) || price < 0) {
    return { error: 'Price must be zero or more.' };
  }
  patch.price = price;

  const currency = String(values.currency ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { error: 'Currency must be a three-letter code, such as KES.' };
  }
  patch.currency = currency;

  const visibility = String(values.visibility ?? '');
  if (!['public', 'unlisted'].includes(visibility)) {
    return { error: 'Choose public or unlisted visibility.' };
  }
  patch.visibility = visibility;

  const rawEditionSize = String(values.edition_size ?? '').trim();
  const editionSize = rawEditionSize === '' ? null : Number(rawEditionSize);
  if (editionSize !== null && (!Number.isInteger(editionSize) || editionSize < 1)) {
    return { error: 'Edition size must be a positive whole number or left empty.' };
  }
  const acquired = Number.isInteger(acquiredCount) && acquiredCount > 0 ? acquiredCount : 0;
  if (editionSize !== null && editionSize < acquired) {
    return { error: `Edition size cannot be below the ${acquired} copies already acquired.` };
  }
  patch.edition_size = editionSize;

  return { patch };
}
