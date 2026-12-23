(() => {
  'use strict';

  const form = document.getElementById('request-form');
  if (!form) return;
  const fields = document.getElementById('request-fields');
  const service = form.elements.namedItem('service');
  const submitButton = document.getElementById('request-submit');
  const progress = document.getElementById('request-progress');
  const errorPanel = document.getElementById('request-error');
  const errorMessage = document.getElementById('request-error-message');
  const successPanel = document.getElementById('request-success');
  const emailLink = document.getElementById('request-email-link');
  const whatsappLink = document.getElementById('request-whatsapp-link');
  const storageKey = 'housinghues.request.submissionId';
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const conditionalSections = [
    ['Talent', document.getElementById('request-talent-details')],
    ['Events', document.getElementById('request-event-details')],
    ['Proposal or documentation support', document.getElementById('request-proposal-details')]
  ];
  let submissionId = null;
  let submitting = false;

  // Only an opaque UUID is persisted. Form entries remain in this page's memory.
  try {
    const savedId = window.sessionStorage.getItem(storageKey);
    if (savedId && uuidPattern.test(savedId)) submissionId = savedId;
  } catch (_) {
    // Private/restricted storage still permits same-page retries with the in-memory ID.
  }

  function updateServiceDetails() {
    conditionalSections.forEach(([value, section]) => {
      const active = service.value === value;
      section.hidden = !active;
      section.disabled = !active;
    });
  }

  function preselectFromQuery() {
    const query = new URLSearchParams(window.location.search);
    let requested = (query.get('service') || '').trim();
    const talent = (query.get('talent') || '').trim();
    const aliases = {
      other: 'Collaborations', collaboration: 'Collaborations', collabs: 'Collaborations',
      event: 'Events', social: 'Social media', 'social-media': 'Social media',
      general: 'General quote', quote: 'General quote', proposal: 'Proposal or documentation support',
      documentation: 'Proposal or documentation support', 'proposal-support': 'Proposal or documentation support',
      unsure: 'Not sure yet', 'not-sure-yet': 'Not sure yet'
    };
    requested = aliases[requested.toLowerCase()] || requested;
    if (!requested && talent) requested = 'Talent';
    const matching = Array.from(service.options).find(option =>
      option.value && option.value.toLowerCase() === requested.toLowerCase()
    );
    if (matching) service.value = matching.value;
    if (talent) form.elements.namedItem('talent').value = talent.slice(0, 120);
    updateServiceDetails();
  }

  function getSubmissionId() {
    if (submissionId) return submissionId;
    if (typeof window.crypto.randomUUID === 'function') {
      submissionId = window.crypto.randomUUID();
    } else {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      submissionId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    try { window.sessionStorage.setItem(storageKey, submissionId); } catch (_) { /* Retry in memory. */ }
    return submissionId;
  }

  function clearSubmissionId() {
    submissionId = null;
    try { window.sessionStorage.removeItem(storageKey); } catch (_) { /* Storage may be blocked. */ }
  }

  function value(name) {
    return String(form.elements.namedItem(name).value || '').trim();
  }

  function supportingLinks() {
    return value('links').split(/\r?\n/).map(link => link.trim()).filter(Boolean);
  }

  function validateBrief() {
    ['name', 'message'].forEach(name => {
      form.elements.namedItem(name).setCustomValidity(value(name) ? '' : `Please enter your ${name === 'name' ? 'name' : 'message'}.`);
    });
    const invalidLink = supportingLinks().some(link => {
      try {
        const url = new URL(link);
        return !['http:', 'https:'].includes(url.protocol) || !url.hostname || Boolean(url.username || url.password);
      } catch (_) { return true; }
    });
    form.elements.namedItem('links').setCustomValidity(invalidLink ? 'Use a complete public http:// or https:// URL on each line, without login credentials.' : '');
    if (invalidLink) document.getElementById('request-optional').open = true;
    return form.reportValidity();
  }

  function sourcePage() {
    const supplied = new URLSearchParams(window.location.search).get('source');
    if (supplied) {
      try {
        const source = new URL(supplied, window.location.href);
        if (source.origin === window.location.origin && !source.username && !source.password) return source.href;
      } catch (_) { /* Ignore invalid source values. */ }
    }
    try {
      const referrer = new URL(document.referrer);
      if (referrer.origin === window.location.origin && referrer.pathname !== window.location.pathname) return referrer.href;
    } catch (_) { /* No same-site referring page. */ }
    return window.location.href;
  }

  function buildPayload() {
    const enquiryTypes = {
      Talent: 'talent', Events: 'events', Collaborations: 'collaborations',
      'Proposal or documentation support': 'proposal', 'General quote': 'general',
      'Not sure yet': 'general'
    };
    const payload = {
      name: value('name'), email: value('email'), service: service.value,
      message: value('message'), consent: form.elements.namedItem('consent').checked,
      source: sourcePage(), enquiryType: enquiryTypes[service.value] || 'project',
      submissionId: getSubmissionId(), website: value('website')
    };
    ['organisation', 'phone', 'timeline', 'budget'].forEach(name => {
      if (value(name)) payload[name] = value(name);
    });
    const links = supportingLinks();
    if (links.length) payload.links = links;
    let projectDetails = {};
    if (service.value === 'Talent') {
      projectDetails = { talent: value('talent'), date: value('talentDate'), location: value('talentLocation') };
    } else if (service.value === 'Events') {
      projectDetails = { eventType: value('eventType'), date: value('eventDate'), location: value('eventLocation') };
    } else if (service.value === 'Proposal or documentation support') {
      projectDetails = { supportType: value('supportType') };
    }
    Object.keys(projectDetails).forEach(key => { if (!projectDetails[key]) delete projectDetails[key]; });
    if (Object.keys(projectDetails).length) payload.projectDetails = projectDetails;
    return payload;
  }

  function updateContactLinks(payload, reference) {
    const lines = [reference ? 'Hi Housing Hues, I’m following up on my saved enquiry.' : 'Hi Housing Hues, I’d like to make an enquiry. Online receipt has not been confirmed.'];
    if (reference) lines.push(`Reference: ${reference}`);
    else lines.push(`Online submission ID (receipt unconfirmed): ${payload.submissionId}`);
    lines.push(`Name: ${payload.name}`, `Email: ${payload.email}`, `Service: ${payload.service}`);
    ['organisation', 'phone', 'timeline', 'budget'].forEach(name => {
      if (payload[name]) lines.push(`${name[0].toUpperCase() + name.slice(1)}: ${payload[name]}`);
    });
    if (payload.projectDetails) Object.entries(payload.projectDetails).forEach(([key, detail]) => lines.push(`${key}: ${detail}`));
    lines.push('', payload.message);
    if (payload.links) lines.push('', 'Supporting links:', ...payload.links);
    const message = lines.join('\n');
    const subject = reference ? `Housing Hues enquiry ${reference}` : `Housing Hues enquiry — ${payload.service}`;
    emailLink.href = `mailto:info@housinghues.co.za?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    whatsappLink.href = `https://wa.me/27726440592?text=${encodeURIComponent(message)}`;
    document.getElementById('request-fallback-help').textContent = 'These links include your enquiry details in a draft. Opening your email app or WhatsApp shares the draft with that app; you choose whether to send it. Nothing is sent automatically.';
  }

  function serverMessage(body) {
    if (!body || typeof body !== 'object') return '';
    const message = typeof body.error === 'string' ? body.error :
      typeof body.message === 'string' ? body.message :
      body.error && typeof body.error.message === 'string' ? body.error.message : '';
    return message.trim().slice(0, 600);
  }

  function applyServerFieldErrors(body) {
    if (!body || typeof body !== 'object') return;
    const errors = body.fieldErrors || body.errors;
    if (!errors || typeof errors !== 'object' || Array.isArray(errors)) return;
    Object.entries(errors).forEach(([name, message]) => {
      const input = form.elements.namedItem(name);
      const text = Array.isArray(message) ? message.filter(item => typeof item === 'string').join(' ') : message;
      if (input && !input.disabled && typeof input.setCustomValidity === 'function' && typeof text === 'string') {
        input.setCustomValidity(text.slice(0, 300));
        if (input.closest('#request-optional')) document.getElementById('request-optional').open = true;
      }
    });
  }

  function showSuccess(body, payload) {
    document.getElementById('request-reference').textContent = body.reference;
    const notifications = {
      sent: 'Team notification: the server reports it has been sent. This does not confirm that anyone has read it.',
      pending: 'Team notification is pending. Your enquiry is saved, but notification delivery has not been confirmed. You can follow up by email or WhatsApp with your reference.',
      unavailable: 'Team notification is unavailable. Your enquiry is saved; please use email or WhatsApp with your reference to follow up.'
    };
    document.getElementById('request-notification').textContent = notifications[body.notification];
    updateContactLinks(payload, body.reference);
    form.hidden = true;
    successPanel.hidden = false;
    clearSubmissionId();
    successPanel.focus();
  }

  form.addEventListener('input', event => {
    if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
  });
  form.addEventListener('change', event => {
    if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
    if (event.target === service) updateServiceDetails();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting || !validateBrief()) return;
    errorPanel.hidden = true;
    document.getElementById('request-revised').hidden = true;
    document.getElementById('request-revised-help').hidden = true;
    let payload;
    try { payload = buildPayload(); } catch (_) {
      errorMessage.textContent = 'We couldn’t prepare a secure submission ID. No enquiry was sent. Please use email or WhatsApp instead.';
      errorPanel.hidden = false;
      errorPanel.focus();
      return;
    }
    submitting = true;
    fields.disabled = true;
    submitButton.disabled = true;
    submitButton.textContent = 'Sending…';
    form.setAttribute('aria-busy', 'true');
    progress.textContent = 'Sending your enquiry. Waiting for confirmation from the server…';
    progress.hidden = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    let body = null;
    try {
      const response = await fetch('/api/enquiries', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin', body: JSON.stringify(payload), signal: controller.signal
      });
      try { body = await response.json(); } catch (_) { /* An invalid response is not confirmation. */ }
      if (response.status === 409) {
        document.getElementById('request-revised').hidden = false;
        document.getElementById('request-revised-help').hidden = false;
        throw new Error('These revised details do not match the earlier attempt using this submission ID. Restore the earlier details to retry, contact us to check receipt, or deliberately start a separate submission below.');
      }
      if (!response.ok || !body || body.ok !== true || typeof body.reference !== 'string' || !body.reference.trim() || !['sent', 'pending', 'unavailable'].includes(body.notification)) {
        throw new Error(serverMessage(body) || 'We couldn’t confirm that your enquiry was saved. Please retry, or use email or WhatsApp.');
      }
      showSuccess(body, payload);
    } catch (error) {
      updateContactLinks(payload);
      errorMessage.textContent = error.name === 'AbortError' ?
        'The server took too long to confirm receipt. Your enquiry may or may not have been saved. Retry with the same submission ID, or contact us directly.' :
        error instanceof TypeError ? 'We couldn’t reach the server to confirm receipt. Check your connection and retry, or contact us directly.' :
        error.message || 'We couldn’t confirm receipt. Please retry or contact us directly.';
      errorPanel.hidden = false;
      submitButton.textContent = 'Retry enquiry';
    } finally {
      window.clearTimeout(timeout);
      submitting = false;
      fields.disabled = false;
      submitButton.disabled = false;
      form.removeAttribute('aria-busy');
      progress.hidden = true;
      if (!form.hidden) {
        applyServerFieldErrors(body);
        errorPanel.focus();
      }
    }
  });

  document.getElementById('request-revised').addEventListener('click', () => {
    if (submitting) return;
    clearSubmissionId();
    errorPanel.hidden = true;
    submitButton.textContent = 'Send revised enquiry';
    progress.textContent = 'Your details are unchanged. The next submission will use a new ID; the earlier attempt may already be saved.';
    progress.hidden = false;
    submitButton.focus();
  });

  document.getElementById('request-new').addEventListener('click', () => {
    form.reset();
    Array.from(form.elements).forEach(input => {
      if (typeof input.setCustomValidity === 'function') input.setCustomValidity('');
    });
    document.getElementById('request-optional').open = false;
    errorPanel.hidden = true;
    successPanel.hidden = true;
    form.hidden = false;
    submitButton.textContent = 'Send enquiry';
    emailLink.href = 'mailto:info@housinghues.co.za';
    whatsappLink.href = 'https://wa.me/27726440592';
    document.getElementById('request-fallback-help').textContent = 'These links open your own email app or WhatsApp. You choose whether to send a message; opening a link does not send it.';
    preselectFromQuery();
    form.elements.namedItem('name').focus();
  });

  preselectFromQuery();
  submitButton.disabled = false;
})();
