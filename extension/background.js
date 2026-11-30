// Must match AppOptions.DefaultPort in the desktop app.
const APP_URL = 'http://127.0.0.1:47811';
const MENU_ID = 'send-to-job-manager';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Send to Job Manager',
    contexts: ['page', 'selection'],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID && tab?.id !== undefined) sendTab(tab);
});

chrome.action.onClicked.addListener((tab) => sendTab(tab));

async function sendTab(tab) {
  let job;
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJob });
    job = injection?.result;
  } catch {
    // A browser allows no scripts on some pages, for example its own pages and its add-on store.
  }
  job ??= { title: tab.title, url: tab.url, source: hostOf(tab.url) };

  let response;
  try {
    response = await fetch(`${APP_URL}/api/captures`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(job),
    });
  } catch (error) {
    notify('Job Manager is not running', `Start the Job Manager app, then try again. (${error.message})`);
    return;
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    notify('Job Manager did not take the job ad', problem?.detail ?? `HTTP ${response.status}`);
  }
}

function notify(title, message) {
  chrome.notifications.create('', { type: 'basic', iconUrl: 'icons/icon128.png', title, message });
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
}

// Runs inside the job ad page. The browser serializes this function, so it must not use anything from outside it.
function extractJob() {
  const clean = (value) => {
    const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
    return text || undefined;
  };
  const asArray = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
  const meta = (name) =>
    document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') ?? undefined;

  // DOMParser builds an inert document: scripts do not run and images do not load.
  const htmlToText = (html, depth = 0) => {
    if (typeof html !== 'string' || !html.trim()) return undefined;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    doc.querySelectorAll('li').forEach((li) => li.prepend('• '));
    doc.querySelectorAll('div, li, tr').forEach((el) => el.append('\n'));
    doc.querySelectorAll('p, ul, ol, h1, h2, h3, h4, h5, h6').forEach((el) => el.append('\n\n'));
    const text = (doc.body.textContent ?? '')
      .split('\n')
      .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    // Some sites escape the HTML twice, so the first pass still leaves tags in the text.
    if (depth === 0 && /<(p|br|li|ul|div|strong)\b/i.test(text)) return htmlToText(text, 1);
    return text || undefined;
  };

  // All JSON-LD objects of the page, including those nested in @graph.
  const nodes = [];
  const collect = (node) => {
    for (const item of asArray(node)) {
      if (!item || typeof item !== 'object') continue;
      nodes.push(item);
      collect(item['@graph']);
    }
  };
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      collect(JSON.parse(script.textContent));
    } catch {
      // Some sites ship invalid JSON-LD. Try the next block.
    }
  }
  const ofType = (type) => nodes.filter((node) => asArray(node['@type']).includes(type));
  const posting = ofType('JobPosting')[0];

  // Some sites use microdata attributes instead of JSON-LD.
  const microdata = document.querySelector('[itemtype*="schema.org/JobPosting"]');
  const microValue = (element) => clean(element?.getAttribute('content') ?? element?.textContent);
  const micro = (selector) => microValue(microdata?.querySelector(selector));

  // hiringOrganization is either a nested organization with a name, or a plain text value.
  // Pages also put the property on large text blocks, so only short values count.
  const microCompany = () => {
    for (const element of microdata?.querySelectorAll('[itemprop~="hiringOrganization"]') ?? []) {
      const nested = element.querySelector('[itemprop~="name"]');
      const value = nested ? microValue(nested) : element.querySelector('[itemprop]') ? undefined : microValue(element);
      if (value && value.length < 80) return value;
    }
    return undefined;
  };

  const microLocation = () => {
    const cities = [...(microdata?.querySelectorAll('[itemprop~="jobLocation"] [itemprop~="addressLocality"]') ?? [])]
      .map(microValue)
      .filter(Boolean);
    return clean([...new Set(cities)].join(' / '));
  };

  // "NORTHWIND" becomes "Northwind" when the page mostly writes the name that way. "TAILSPIN24" stays as it is.
  // Mail addresses and links such as "jobs@tailspin24.example" do not count.
  const preferNormalCase = (name) => {
    if (!name || name !== name.toUpperCase() || !/\p{Lu}{4,}/u.test(name)) return name;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}@./-])${escaped}(?![\\p{L}\\p{N}@]|\\.\\p{L})`, 'giu');
    const counts = new Map();
    for (const variant of root.textContent.match(pattern) ?? []) counts.set(variant, (counts.get(variant) ?? 0) + 1);
    const normal = [...counts.entries()]
      .filter(([variant]) => /^\p{Lu}/u.test(variant) && variant !== variant.toUpperCase())
      .sort((a, b) => b[1] - a[1])[0];
    return normal && normal[1] >= (counts.get(name) ?? 0) ? normal[0] : name;
  };

  const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const ownText = (element) =>
    [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join(' ')
      .trim();
  // Screen reader texts such as "Stellendetails zu:" have a box of one pixel.
  const shown = (element) => {
    const box = element.getBoundingClientRect();
    return box.width > 1 && box.height > 1;
  };

  // Dialogs, navigation, link lists and other page furniture hold no ad text. Text hidden from
  // screen readers often repeats other text, but it can be the visible title of a dialog.
  const panels =
    'nav, header, footer, aside, form, dialog, [role="dialog"], [role="navigation"], [role="banner"], [role="contentinfo"]';
  const furniture = `${panels}, [aria-hidden="true"]`;
  const within = (element, selector, scope) => {
    const panel = element.closest(selector);
    return !!panel && panel !== scope && scope.contains(panel);
  };
  const readableBlocks = (scope) =>
    [...scope.querySelectorAll('p, li, h2, h3, h4, dd')].filter((element) => {
      if (within(element, furniture, scope)) return false;
      const text = element.innerText?.trim() ?? '';
      if (text.length < 25) return false;
      const linkText = [...element.querySelectorAll('a')].reduce((sum, a) => sum + a.innerText.length, 0);
      return linkText / text.length < 0.5;
    });
  const textLength = (elements) => elements.reduce((sum, element) => sum + element.innerText.length, 0);

  // Some sites open the ad in a modal dialog over a list, for example the job recommendations of the
  // Arbeitsagentur. Then the dialog holds the ad, and the page behind it does not. A cookie or consent
  // dialog never counts, even when it holds more text than the ad.
  const consent = /cookie|consent|einwilligung|datenschutz|privacy/i;
  const adDialog = () => {
    if (posting || microdata) return undefined;
    const rest = textLength(readableBlocks(document.body));
    for (const dialog of document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]')) {
      if (dialog.checkVisibility?.() === false || !shown(dialog)) continue;
      const label = `${dialog.getAttribute('aria-label') ?? ''} ${dialog.querySelector('h1, h2, h3')?.textContent ?? ''}`;
      if (consent.test(label)) continue;
      const length = textLength(readableBlocks(dialog));
      if (length >= 500 && length > rest) return dialog;
    }
    return undefined;
  };
  const root = adDialog() ?? document.body;
  const inPage = root === document.body;
  const isFurniture = (element) => within(element, furniture, root);

  // A dialog often shows its title in a styled block, not in an h1: the shown text with the largest font.
  const largestText = () => {
    let best;
    let bestSize = 0;
    for (const element of root.querySelectorAll('*')) {
      const text = ownText(element);
      if (text.length < 3 || text.length > 150 || within(element, panels, root) || !shown(element)) continue;
      const size = parseFloat(getComputedStyle(element).fontSize);
      if (size > bestSize) {
        best = element;
        bestSize = size;
      }
    }
    return best;
  };

  const titleSeparator = /\s+[|–—-]\s+/;
  const titleParts = document.title.split(titleSeparator).map((part) => part.trim()).filter(Boolean);
  const titleStartsWith = (title) => !!title && titleParts[0]?.replace(/^\(\d+\)\s*/, '').toLowerCase() === title.toLowerCase();

  // A list with a detail pane names the list in its h1, for example "Jobs", and the selected job in the
  // page title. Then the shown heading with the text of the page title is the job title.
  const pageHeading = () => {
    const h1 = document.querySelector('h1');
    if (h1 && titleStartsWith(clean(h1.textContent))) return h1;
    const titled = [...document.querySelectorAll('h1, h2, h3')].find(
      (element) => shown(element) && !isFurniture(element) && titleStartsWith(clean(element.textContent)),
    );
    return titled ?? h1;
  };

  // A short summary of the ad. Many job boards write "in 20354 Hamburg bei Company GmbH, Vollzeit" here.
  // In a dialog, the summary of the page describes the list behind it.
  const summary = inPage ? clean(meta('og:description') ?? meta('description') ?? meta('twitter:description')) : undefined;
  const heading = inPage ? pageHeading() : ([...root.querySelectorAll('h1')].find(shown) ?? largestText());

  // Readable text blocks of the ad.
  const blocks = readableBlocks(root);

  // The ad text: the smallest element that holds most of the readable text of the page.
  const content = (() => {
    const weight = new Map();
    let total = 0;
    for (const block of blocks) {
      const length = block.innerText.length;
      total += length;
      for (let element = block.parentElement; element && element !== document.body; element = element.parentElement) {
        weight.set(element, (weight.get(element) ?? 0) + length);
      }
    }
    let best;
    let bestDepth = -1;
    for (const [element, sum] of weight) {
      if (sum < total * 0.75) continue;
      let depth = 0;
      for (let parent = element; parent; parent = parent.parentElement) depth++;
      if (depth > bestDepth) {
        best = element;
        bestDepth = depth;
      }
    }
    return best;
  })();

  // The ad text starts at its first text block, or at the heading right above that block.
  const textStart = (() => {
    const first = blocks.find((block) => content?.contains(block) && (!heading || before(heading, block)));
    if (!first) return undefined;
    for (let element = first; element && element !== content; element = element.parentElement) {
      let sibling = element.previousElementSibling;
      while (sibling && (!sibling.innerText?.trim() || !shown(sibling))) sibling = sibling.previousElementSibling;
      if (sibling?.matches('h2, h3, h4, h5, h6') && sibling !== heading) return sibling;
      if (sibling) break;
    }
    return first;
  })();

  // The ad header lies between the job title and the ad text. Labels there belong to this ad,
  // while labels further down often belong to "similar jobs".
  const inHeader = (element) =>
    (!heading || before(heading, element)) && (!textStart || before(element, textStart)) && !isFurniture(element);

  const company = () => {
    const org = asArray(posting?.hiringOrganization)[0];
    return clean(typeof org === 'string' ? org : org?.name);
  };

  // Job boards link the company page, for example /unternehmen/contoso/, in
  // the breadcrumb and below the title.
  const companyPath = /\/(unternehmen|firma|firmen|arbeitgeber|company|companies|employer|employers|cmp)\//i;
  const companyLinkText = (a) => {
    const text = clean(a.textContent);
    return text && text.length < 80 && !/^(alle|all|mehr|more|weitere)\b/i.test(text) ? text : undefined;
  };
  const breadcrumbCompany = () => {
    for (const list of ofType('BreadcrumbList')) {
      for (const item of asArray(list.itemListElement)) {
        const url = typeof item?.item === 'string' ? item.item : (item?.item?.['@id'] ?? item?.item?.url);
        if (typeof url === 'string' && companyPath.test(url)) return clean(item.name ?? item.item?.name);
      }
    }
    const crumbs = '[class*="breadcrumb" i] a[href], nav[aria-label*="breadcrumb" i] a[href], [itemtype*="BreadcrumbList"] a[href]';
    for (const a of root.querySelectorAll(crumbs)) {
      if (companyPath.test(a.getAttribute('href'))) return companyLinkText(a);
    }
    return undefined;
  };
  const headerCompanyLink = () => {
    for (const a of root.querySelectorAll('a[href]')) {
      if (inHeader(a) && companyPath.test(a.getAttribute('href')) && companyLinkText(a)) return companyLinkText(a);
    }
    return undefined;
  };

  // A label in the ad header, for example "Arbeitgeber: Contoso Deutschland GmbH".
  const companyLabel = /^(arbeitgeber|unternehmen|firma|company|employer)\s*:?$/i;
  const labeledCompany = () => {
    for (const element of root.querySelectorAll('*')) {
      if (!inHeader(element) || !companyLabel.test(ownText(element))) continue;
      const value = clean(element.nextElementSibling?.textContent);
      if (value && value.length < 80) return value;
    }
    return undefined;
  };

  // Only summaries that describe a job, such as "Stellenangebot X in Hamburg bei Company vom ...".
  // In free text, "bei" is followed by too many other words.
  const summaryCompany = () => {
    if (!/^(stellenangebot|stellenanzeige|jobangebot|job|stelle)\b/i.test(summary ?? '')) return undefined;
    const match = summary.match(/\b(?:bei|at)\s+([A-ZÄÖÜ0-9][^,;(]{1,80}?)(?=\s+(?:vom|in|seit|ab|since|from)\s|[,;(]|\.\s|\.?$)/);
    return clean(match?.[1]);
  };

  // LinkedIn and others use page titles like "Job title | Company | Site".
  const titleCompany = (title) => (titleParts.length >= 3 && titleStartsWith(title) ? clean(titleParts[1]) : undefined);

  // Career pages of a company use titles like "Job title - TAILSPIN24 Karriere".
  // A job board can be called "Tailspin Jobs", so "Contoso Jobs" names the
  // company only when og:site_name says "Contoso".
  const careerSuffix = /^(.+?)\s+(?:karriere|careers?)$/i;
  const jobsSuffix = /^(.+?)\s+(?:jobs|stellenangebote)$/i;
  const careerTitleCompany = (title) => {
    if (titleParts.length < 2 || !titleStartsWith(title)) return undefined;
    const suffix = titleParts[titleParts.length - 1];
    const careerCompany = clean(suffix.match(careerSuffix)?.[1]);
    const jobsCompany = clean(suffix.match(jobsSuffix)?.[1]);
    const siteName = clean(meta('og:site_name'));
    const ownSite = jobsCompany?.toLowerCase() === siteName?.toLowerCase();
    return careerCompany ?? (ownSite ? jobsCompany : undefined);
  };

  // StepStone puts all cities of an ad into streetAddress, for example "Berlin, Hamburg, München",
  // and only the first city into addressLocality. A real street address contains digits.
  const citiesOf = (address) => {
    const locality = clean(address?.addressLocality);
    const street = clean(address?.streetAddress);
    if (!locality || !street || /\d/.test(street) || !street.includes(',')) return [locality];
    const items = street.split(',').map(clean).filter(Boolean);
    const isCityList = items.every((item) => item.length < 40) && items.some((item) => item.toLowerCase() === locality.toLowerCase());
    return isCityList ? [...new Set(items)] : [locality];
  };

  const jobLocation = () => {
    const parts = asArray(posting?.jobLocation).flatMap((place) => {
      const address = place?.address ?? place;
      if (typeof address === 'string') return [clean(address)];
      const country = typeof address?.addressCountry === 'string' ? address.addressCountry : address?.addressCountry?.name;
      // A German city needs neither state nor country: "Hamburg, Hamburg, DE" is Hamburg.
      const german = !clean(country) || /^(de|deu|deutschland|germany)$/i.test(clean(country));
      return citiesOf(address).map((city) =>
        german
          ? city
          : [city, clean(address?.addressRegion) === city ? undefined : address?.addressRegion, country].map(clean).filter(Boolean).join(', '),
      );
    });
    if (asArray(posting?.jobLocationType).includes('TELECOMMUTE')) parts.push('Remote');
    return clean([...new Set(parts.filter(Boolean))].join(' / '));
  };

  // A German postal code followed by the city, for example "20354 Hamburg" or "60311 Frankfurt am Main".
  const postalCity = /\b\d{5}\s+([A-ZÄÖÜ][\wÄÖÜäöüß.\-]*(?:\s(?:am|an der|an|im|in der|ob der)\s[A-ZÄÖÜ][\wÄÖÜäöüß.\-]*)?)/;
  // textContent runs adjacent elements together, as in "99084 ErfurtKarte anzeigen". Hidden text counts too.
  const spacedText = (element) => {
    const parts = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node.textContent);
    return parts.join(' ').replace(/\s+/g, ' ');
  };
  const locationAreas =
    '[class*="location" i], [id*="location" i], [class*="address" i], [class*="standort" i], [id*="standort" i], [class*="map" i]';
  const locationIcons =
    'svg[class*="map-marker" i], svg[class*="location" i], i[class*="map-marker" i], i[class*="location" i], i[class*="map-pin" i], [class*="icon-location" i]';
  const fallbackLocation = (title) => {
    const cities = [];
    const addCities = (text) => {
      for (const match of text?.matchAll(new RegExp(postalCity.source, 'g')) ?? []) {
        const city = clean(match[1]);
        if (city && !cities.includes(city)) cities.push(city);
      }
    };
    // Ads with several locations often hide all but the first in a collapsed list, so hidden text counts too.
    // The summary comes last, because some job boards name only one of the locations there.
    for (const element of root.querySelectorAll(locationAreas)) {
      if (!element.closest('footer, nav')) addCities(spacedText(element));
    }
    addCities(summary);
    if (cities.length > 0) return cities.join(' / ');

    // A city next to a location pin in the ad header, for example "Hamburg" on a career page.
    for (const icon of root.querySelectorAll(locationIcons)) {
      const text = clean(icon.parentElement?.textContent);
      if (inHeader(icon) && text && text.length < 60 && !/\d/.test(text)) return text;
    }

    // A short location line in the ad header, for example "United States, Multiple Locations, Multiple
    // Locations" in the detail pane of a job list. A repeated part counts once.
    for (const element of root.querySelectorAll(locationAreas)) {
      const text = clean(element.textContent);
      if (!inHeader(element) || !shown(element) || !text || text.length > 80 || /\d/.test(text)) continue;
      return [...new Set(text.split(/\s*,\s*/).filter(Boolean))].join(', ');
    }

    // Titles like "Developer (m/w/d), Hamburg" end with the city. After a dash,
    // a tab title names the site: "Developer, Hamburg - Contoso Karriere". A
    // summary goes on with free text after the title.
    const fullTitle = inPage ? (meta('og:title') ?? document.title) : undefined;
    if (!title || !fullTitle?.startsWith(title)) return undefined;
    const rest = clean(fullTitle.slice(title.length))?.match(/^,\s*(.+)$/)?.[1];
    const city = clean(rest?.split(titleSeparator)[0]);
    if (!city || city.length >= 40 || /[\d|.!?]/.test(city)) return undefined;
    const withoutEmploymentNote = (part) =>
      part.replace(/\s*\(([^)]*)\)/g, (note, text) =>
        isEmploymentLabel(text) ? '' : note,
      );
    const places = city
      .split(/\s*,\s*/)
      .map(withoutEmploymentNote)
      .filter((part) => part && !isEmploymentLabel(part));
    return clean(places.join(', '));
  };

  const schemaEmploymentLabel = (code) => {
    const words = code.replace(/_/g, ' ').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  };
  const schemaEmploymentCode = /^[A-Z]+$|^[A-Za-z]+(?:_[A-Za-z]+)+$/;
  const employmentLabel = (type) =>
    String(type)
      .trim()
      .split(/(\s*,\s*)/)
      .map((part) =>
        schemaEmploymentCode.test(part) ? schemaEmploymentLabel(part) : part,
      )
      .join('');
  const employmentType = () =>
    clean(asArray(posting?.employmentType).map(employmentLabel).join(', '));
  const microEmploymentType = () => {
    const type = micro('[itemprop~="employmentType"]');
    return type && employmentLabel(type);
  };

  const employmentWords = [
    [/\bvollzeit\b/i, 'Vollzeit'],
    [/\bteilzeit\b/i, 'Teilzeit'],
    [/\bfull[\s-]?time\b/i, 'Full time'],
    [/\bpart[\s-]?time\b/i, 'Part time'],
    [/\bwerkstudent/i, 'Werkstudent'],
    [/\bpraktikum\b|\binternship\b/i, 'Praktikum'],
    [/\bminijob\b/i, 'Minijob'],
    [/\bfreelance|\bfreiberuflich/i, 'Freelance'],
    [/\bfestanstellung\b/i, 'Festanstellung'],
    [/\bunbefristet\b/i, 'Unbefristet'],
    [/(?<!un)befristet\b/i, 'Befristet'],
  ];
  const isEmploymentLabel = (text) =>
    text
      .split(/\s*(?:\/|,|·|\||&|\bund\b|\band\b)\s*/i)
      .filter(Boolean)
      .every((part) => part.length < 25 && employmentWords.some(([pattern]) => pattern.test(part)));
  // Only the summary and short labels in the ad header count. The ad text mentions such words in other contexts too.
  const fallbackEmployment = () => {
    const labels = [];
    for (const element of root.querySelectorAll('*')) {
      if (!inHeader(element)) continue;
      // Own text only, so a badge with an icon element still counts: <span><i></i>Vollzeit</span>.
      // A note in brackets, as in "Teilzeit (Vormittag, Nachmittag)", is no employment type.
      const text = ownText(element).replace(/\s*\([^)]*\)/g, '').trim();
      if (text.length > 0 && text.length < 40 && isEmploymentLabel(text)) labels.push(text);
    }
    const sources = summary ? [summary, ...labels] : labels;
    const found = employmentWords.filter(([pattern]) => sources.some((text) => pattern.test(text)));
    return clean(found.map(([, label]) => label).join(', '));
  };

  const salary = () => {
    const base = posting?.baseSalary;
    if (!base) return undefined;
    if (typeof base !== 'object') return clean(String(base));
    const value = base.value ?? {};
    const amount = (n) => (typeof n === 'number' ? n.toLocaleString() : clean(String(n ?? '')));
    const range =
      typeof value === 'object'
        ? value.minValue != null && value.maxValue != null
          ? `${amount(value.minValue)} – ${amount(value.maxValue)}`
          : amount(value.value ?? value.minValue ?? value.maxValue)
        : amount(value);
    const unit = typeof value === 'object' && value.unitText ? ` / ${String(value.unitText).toLowerCase()}` : '';
    return range ? clean(`${range} ${base.currency ?? ''}${unit}`) : undefined;
  };

  const mainText = () => {
    if (!content) return undefined;
    // Buttons such as "jetzt bewerben" and links that stand on their own line are not part of the ad text.
    // Mail and phone links stay, because a contact address belongs to the ad.
    const controls = new Set();
    for (const element of content.querySelectorAll('button, [role="button"], a:not([href^="mailto:"]):not([href^="tel:"])')) {
      const text = clean(element.innerText);
      if (!text || text.length > 40) continue;
      const isButton = element.matches('button, [role="button"], [class*="button" i], [class*="btn" i], [class*="cta" i]');
      if (isButton || clean(element.parentElement?.innerText) === text) controls.add(text);
    }
    let text = content.innerText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => !controls.has(clean(line)))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    // If the ad text contains the page header, drop the title, buttons and labels above the ad text.
    if (heading && content.contains(heading)) {
      const startLine = textStart?.innerText.trim().split('\n')[0];
      const start = startLine ? text.indexOf(startLine) : -1;
      if (start > 0) text = text.slice(start);
    }
    return text.length > 200 ? text : undefined;
  };

  // Some sites put only a teaser into the job data, for example two sentences, while the page shows the whole ad.
  const description = () => {
    const structured = htmlToText(posting?.description);
    const page = mainText();
    if (structured && (!page || structured.length >= 500 || structured.length >= page.length / 2)) return structured;
    return page ?? structured ?? summary;
  };

  const selection = window.getSelection()?.toString().trim();
  // The title of the page describes the list behind a dialog, not the ad in it.
  const pageTitle = () => (inPage ? (clean(meta('og:title')) ?? clean(document.title)) : undefined);
  const title = clean(posting?.title) ?? micro('[itemprop~="title"]') ?? clean(heading?.textContent) ?? pageTitle();

  return {
    title,
    company: preferNormalCase(
      company() ??
        microCompany() ??
        breadcrumbCompany() ??
        headerCompanyLink() ??
        summaryCompany() ??
        titleCompany(title) ??
        careerTitleCompany(title) ??
        labeledCompany(),
    ),
    location: jobLocation() ?? microLocation() ?? fallbackLocation(title),
    employmentType: employmentType() ?? microEmploymentType() ?? fallbackEmployment(),
    salary: salary(),
    description: selection || description(),
    url: location.href,
    source: location.hostname.replace(/^www\./, ''),
  };
}
