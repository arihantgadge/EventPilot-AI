import type { Language } from "../types";

type Dict = Record<string, string>;

const STRINGS: Record<Language, Dict> = {
  en: {
    "summary.intro": "Plan ready for your {type} for {guests} guests in {city} on {date}.",
    "summary.total": "The recommended package costs {total} against your {budget} budget, with a quality score of {quality}/100.",
    "summary.headroom": "{amount} stays unspent, including the contingency reserve.",
    "summary.negotiation": "The Negotiation Agent found {count} counteroffer opportunities worth up to {amount}.",
    "summary.conflicts": "{count} high priority schedule conflict needs attention: {first}.",
    "summary.theme": "Suggested theme: {theme}.",
    "assistant.no_event": "Pick an event first, or describe a new one and I will plan it.",
    "assistant.no_change": "I could not find a change to apply. Try something like \"make it 250 guests\" or \"add a photographer\".",
    "assistant.changed": "Done. I applied: {changes}. Version {version} is saved; the previous version is kept in history.",
    "assistant.budget": "Budget {budget}. Planned spend {planned}, booked so far {committed}, remaining {remaining}.",
    "nav.planner": "AI planner", "nav.dashboard": "Dashboard", "nav.marketplace": "Marketplace", "nav.assistant": "Assistant",
    "planner.title": "Describe your event in one sentence",
    "planner.cta": "Plan my event",
  },
  hi: {
    "summary.intro": "{city} में {date} को {guests} मेहमानों के {type} की योजना तैयार है।",
    "summary.total": "सुझाया गया पैकेज {total} का है, आपका बजट {budget} है, गुणवत्ता स्कोर {quality}/100।",
    "summary.headroom": "आपात निधि सहित {amount} बचे रहेंगे।",
    "summary.negotiation": "मोलभाव एजेंट को {count} मौके मिले, जिनसे {amount} तक की बचत हो सकती है।",
    "summary.conflicts": "{count} ज़रूरी समय संबंधी टकराव पर ध्यान दें: {first}।",
    "summary.theme": "सुझाई गई थीम: {theme}।",
    "assistant.no_event": "पहले कोई इवेंट चुनें, या नया इवेंट बताइए, मैं उसकी योजना बना दूँगा।",
    "assistant.no_change": "मुझे कोई बदलाव समझ नहीं आया। जैसे लिखें: \"250 मेहमान कर दो\" या \"फोटोग्राफर जोड़ो\"।",
    "assistant.changed": "हो गया। बदलाव: {changes}। संस्करण {version} सहेजा गया; पिछला संस्करण इतिहास में है।",
    "assistant.budget": "बजट {budget}। योजना खर्च {planned}, अब तक बुक {committed}, शेष {remaining}।",
    "nav.planner": "AI प्लानर", "nav.dashboard": "डैशबोर्ड", "nav.marketplace": "मार्केटप्लेस", "nav.assistant": "सहायक",
    "planner.title": "अपने इवेंट के बारे में एक वाक्य में बताइए",
    "planner.cta": "मेरा इवेंट प्लान करें",
  },
  mr: {
    "summary.intro": "{city} येथे {date} रोजी {guests} पाहुण्यांच्या {type} चे नियोजन तयार आहे.",
    "summary.total": "सुचवलेले पॅकेज {total} चे आहे, तुमचे बजेट {budget} आहे, गुणवत्ता गुण {quality}/100.",
    "summary.headroom": "आपत्कालीन निधीसह {amount} शिल्लक राहतील.",
    "summary.negotiation": "वाटाघाटी एजंटला {count} संधी सापडल्या, ज्यातून {amount} पर्यंत बचत होऊ शकते.",
    "summary.conflicts": "{count} महत्त्वाच्या वेळापत्रक अडचणीकडे लक्ष द्या: {first}.",
    "summary.theme": "सुचवलेली थीम: {theme}.",
    "assistant.no_event": "आधी एखादा इव्हेंट निवडा, किंवा नवीन इव्हेंट सांगा, मी नियोजन करतो.",
    "assistant.no_change": "मला बदल समजला नाही. उदा. \"250 पाहुणे करा\" किंवा \"फोटोग्राफर जोडा\".",
    "assistant.changed": "झाले. बदल: {changes}. आवृत्ती {version} जतन केली; आधीची आवृत्ती इतिहासात आहे.",
    "assistant.budget": "बजेट {budget}. नियोजित खर्च {planned}, आतापर्यंत बुक {committed}, शिल्लक {remaining}.",
    "nav.planner": "AI नियोजक", "nav.dashboard": "डॅशबोर्ड", "nav.marketplace": "मार्केटप्लेस", "nav.assistant": "सहाय्यक",
    "planner.title": "तुमच्या इव्हेंटबद्दल एका वाक्यात सांगा",
    "planner.cta": "माझा इव्हेंट प्लॅन करा",
  },
};

export function t(lang: Language | string | undefined, key: string, vars: Record<string, string | number> = {}): string {
  const dict = STRINGS[(lang as Language) in STRINGS ? (lang as Language) : "en"];
  const template = dict[key] ?? STRINGS.en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}
