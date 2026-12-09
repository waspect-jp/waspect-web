// Netlify runs this event function for each verified Netlify Forms submission
// (after spam filtering). It signs the event, so the function can't be called
// from outside: https://docs.netlify.com/build/functions/trigger-on-events/
const PORTAL_ID = process.env.HUBSPOT_PORTAL_ID;
const CONTACT_FORM_ID = process.env.HUBSPOT_CONTACT_FORM_ID;
const NEWSLETTER_FORM_ID = process.env.HUBSPOT_NEWSLETTER_FORM_ID;

export default async (req) => {
  const { payload } = await req.json();
  const formName = payload?.form_name;
  const data = payload?.data || {};

  let hubspotFormId;
  let fields;

  if (formName === 'contact') {
    hubspotFormId = CONTACT_FORM_ID;
    fields = [
      { name: 'full_name', value: data.name || '' },
      { name: 'email', value: data.email || '' },
      { name: 'company', value: data.organization || '' },
      { name: 'jobtitle', value: data.role || '' },
      { name: 'message', value: data.message || '' },
      { name: 'identity', value: data.identity || '' },
    ];
  } else if (formName === 'newsletter') {
    hubspotFormId = NEWSLETTER_FORM_ID;
    fields = [
      { name: 'email', value: data.email || '' },
    ];
  } else {
    console.warn(`Not sent to HubSpot: unknown form "${formName}"`);
    return new Response('Unknown form', { status: 400 });
  }

  const res = await fetch(
    `https://api.hsforms.com/submissions/v3/integration/submit/${PORTAL_ID}/${hubspotFormId}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    }
  );

  if (!res.ok) {
    console.error(`HubSpot rejected the ${formName} submission: ${res.status} ${await res.text()}`);
    return new Response('HubSpot rejected the submission', { status: 502 });
  }

  return new Response('OK');
};
