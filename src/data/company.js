/** Public contact details. Values saved in the Admin portal take priority over these. */
export const COMPANY_PHONE = '+91 91769 21296';
export const COMPANY_EMAIL = 'contactus@sportsaal.in';

export const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
