'use client';
import { useState } from 'react';
import Link from 'next/link';
import { getCountries } from 'libphonenumber-js/min';
import { Phone, MapPin, Home, ExternalLink, Siren, HeartHandshake, Car, Landmark } from 'lucide-react';

const languages = {
  en: ['English','Preparedness & contacts','Nearby services','Find a shelter'],
  hi: ['हिन्दी','तैयारी और संपर्क','आस-पास की सेवाएँ','आश्रय खोजें'],
  gu: ['ગુજરાતી','તૈયારી અને સંપર્ક','નજીકની સેવાઓ','આશ્રય શોધો'],
};
type Translation = readonly [string, string, string];
type Contact = [Translation, string];
const groups: {title: Translation; icon: typeof Phone; contacts: Contact[]}[] = [
  { title:['Emergency services','आपातकालीन सेवाएँ','કટોકટીની સેવાઓ'], icon:Siren, contacts:[
    [['Ambulance · Gujarat','एम्बुलेंस · गुजरात','એમ્બ્યુલન્સ · ગુજરાત'], '108'],
    [['Fire and rescue','अग्निशमन और बचाव','અગ્નિશમન અને બચાવ'], '101'],
    [['Police','पुलिस','પોલીસ'], '100'],
    [['National Disaster Response Force','राष्ट्रीय आपदा मोचन बल','રાષ્ટ્રીય આપત્તિ પ્રતિભાવ દળ'], '+91 97110 77372'],
  ]},
  { title:['Gujarat & Vadodara','गुजरात और वडोदरा','ગુજરાત અને વડોદરા'], icon:Landmark, contacts:[
    [['Gujarat relief commissioner','गुजरात राहत आयुक्त','ગુજરાત રાહત કમિશનર'], '1070'],
    [['Vadodara disaster cell','वडोदरा आपदा नियंत्रण कक्ष','વડોદરા આપત્તિ નિયંત્રણ કક્ષ'], '0265 242 7592'],
    [['Vadodara municipal helpline','वडोदरा नगर निगम','વડોદરા મહાનગરપાલિકા'], '1800 233 0265'],
    [['Electricity · MGVCL','बिजली · MGVCL','વીજળી · MGVCL'], '19124'],
  ]},
  { title:['Travel & utilities','यात्रा और जन सेवाएँ','મુસાફરી અને જાહેર સેવાઓ'], icon:Car, contacts:[
    [['National highway assistance','राष्ट्रीय राजमार्ग सहायता','રાષ્ટ્રીય ધોરીમાર્ગ સહાય'], '1033'],
    [['Railway assistance','रेलवे सहायता','રેલવે સહાય'], '139'],
    [['LPG leak','एलपीजी रिसाव','એલપીજી ગેસ લીક'], '1906'],
  ]},
  { title:['Care & protection','सहायता और सुरक्षा','સહાય અને સુરક્ષા'], icon:HeartHandshake, contacts:[
    [['Women’s helpline · Abhayam','महिला हेल्पलाइन · अभयम','મહિલા હેલ્પલાઇન · અભયમ'], '181'],
    [['Child helpline','बाल हेल्पलाइन','બાળ હેલ્પલાઇન'], '1098'],
  ]},
];

const sites: [Translation, string, string][] = [
  [['Disaster alerts','आपदा चेतावनियाँ','આપત્તિ ચેતવણીઓ'], 'NDMA · SACHET', 'https://sachet.ndma.gov.in/'],
  [['Weather and cyclone warnings','मौसम और चक्रवात चेतावनी','હવામાન અને વાવાઝોડાની ચેતવણી'], 'India Meteorological Department', 'https://mausam.imd.gov.in/'],
  [['Flood forecasts','बाढ़ पूर्वानुमान','પૂરની આગાહી'], 'Central Water Commission', 'https://ffs.india-water.gov.in/'],
  [['Recent earthquakes','हाल के भूकंप','તાજેતરના ભૂકંપ'], 'National Center for Seismology', 'https://riseq.seismo.gov.in/riseq/earthquake/recent_earthquake'],
  [['Blood banks and availability','ब्लड बैंक और रक्त उपलब्धता','બ્લડ બેંક અને લોહીની ઉપલબ્ધતા'], 'e-RaktKosh', 'https://eraktkosh.mohfw.gov.in/'],
  [['Rescue and preparedness','बचाव और तैयारी','બચાવ અને તૈયારી'], 'National Disaster Response Force', 'https://www.ndrf.gov.in/?lang=en'],
  [['District helplines','ज़िला हेल्पलाइन','જિલ્લા હેલ્પલાઇન'], 'Vadodara District', 'https://vadodara.nic.in/helpline/'],
  [['Railway support','रेलवे सहायता','રેલવે સહાય'], 'RailMadad', 'https://railmadad.indianrailways.gov.in/madad/final/home.jsp'],
  [['Electricity contacts','बिजली विभाग के संपर्क','વીજ વિભાગના સંપર્કો'], 'MGVCL', 'https://www.mgvcl.com/contact-us.php'],
];

const worldwide: typeof sites = [
  [['Emergency numbers by country','देश के अनुसार आपातकालीन नंबर','દેશ પ્રમાણે કટોકટીના નંબરો'], 'ITU · E.129', 'https://www.itu.int/net/itu-t/inrdb/e129_important_numbers.aspx'],
  [['Global disaster updates','वैश्विक आपदा अपडेट','વૈશ્વિક આપત્તિ સમાચાર'], 'GDACS', 'https://gdacs.org/'],
  [['Severe weather warnings','मौसम चेतावनी','હવામાન ચેતવણીઓ'], 'World Meteorological Organization', 'https://severeweather.wmo.int/'],
  [['Red Cross and Red Crescent directory','रेड क्रॉस और रेड क्रिसेंट निर्देशिका','રેડ ક્રોસ અને રેડ ક્રેસન્ટ ડિરેક્ટરી'], 'IFRC', 'https://www.ifrc.org/national-societies-directory'],
];

const direct: Record<string, [string,string]> = {
  IN:['112','https://www.mha.gov.in/scheme/dial-112-emergency-response-support-system-erss'],
  US:['911','https://www.911.gov/calling-911/frequently-asked-questions/'],
  CA:['911','https://crtc.gc.ca/eng/phone/911/'],
  GB:['999','https://www.gov.uk/contact-police'],
  AU:['000','https://www.triplezero.gov.au/'],
  NZ:['111','https://www.police.govt.nz/contact-us/111-police-emergency'],
};
const eu = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));

export default function EmergencyDirectory({ publicView = false }: {publicView?:boolean}) {
  const [locale,setLocale] = useState<keyof typeof languages>('en');
  const [country,setCountry] = useState('');
  const [,title,services,shelters] = languages[locale];
  const index = locale === 'en' ? 0 : locale === 'hi' ? 1 : 2;
  const translate = (values:Translation) => values[index];
  const region = new Intl.DisplayNames([locale],{type:'region'});
  const options = getCountries().map(code=>({code,label:region.of(code) || code}))
    .sort((a,b)=>a.label.localeCompare(b.label,locale));
  const line = eu.has(country) ? ['112','https://digital-strategy.ec.europa.eu/en/policies/112'] : direct[country];
  const local = country === 'IN';
  const label = translate(['Current country or region','वर्तमान देश या क्षेत्र','હાલનો દેશ અથવા પ્રદેશ']);
  return <section id="emergency-directory" lang={locale} className="mx-auto max-w-6xl space-y-5">
    <div className="flex items-center justify-between flex-wrap gap-3">
      <h1 className="font-bold">{title}</h1>
      <select aria-label="Emergency directory language" className="px-3" value={locale}
        onChange={e=>setLocale(e.target.value as keyof typeof languages)}>
        {Object.entries(languages).map(([key,words])=><option key={key} lang={key} value={key}>{words[0]}</option>)}
      </select>
    </div>
    <div className="rounded-xl bg-white border p-5 space-y-3">
      <label className="font-semibold block" htmlFor="emergency-country">{label}</label>
      <select id="emergency-country" className="w-full px-3" value={country} onChange={e=>setCountry(e.target.value)}>
        <option value="">{translate(['Select your current location','अपना वर्तमान स्थान चुनें','તમારું હાલનું સ્થાન પસંદ કરો'])}</option>
        {options.map(({code,label})=><option key={code} value={code}>{label}</option>)}
      </select>
      <div aria-live="polite" className="flex flex-wrap gap-3 items-center justify-between">
        {country && !line && <p className="text-sm text-slate-700">{translate(['Check the official directory for the local number.', 'स्थानीय नंबर के लिए आधिकारिक निर्देशिका देखें।', 'સ્થાનિક નંબર માટે સત્તાવાર ડિરેક્ટરી જુઓ.'])}</p>}
        {line ? <>
          <a href={'tel:'+line[0]} className="inline-flex gap-2 items-center rounded-lg px-4 py-3 bg-red-700 hover:bg-red-800 text-white font-bold">
            <Phone size={18}/>{translate(['Call','कॉल करें','કૉલ કરો'])} {line[0]} · {region.of(country)}
          </a>
          <a className="text-orange-800 underline" href={line[1]} target="_blank" rel="noopener noreferrer">{translate(['Official guidance','आधिकारिक जानकारी','સત્તાવાર માહિતી'])} ↗</a>
        </> : <a className="text-orange-800 underline" href={worldwide[0][2]} target="_blank" rel="noopener noreferrer">
          {translate(worldwide[0][0])} · ITU ↗
        </a>}
      </div>
    </div>
    {!publicView && <div className="grid gap-3 sm:grid-cols-2 text-orange-800 font-semibold">
      <Link href="/map" className="flex items-center gap-3 p-4 rounded-xl bg-orange-50 border border-orange-200 hover:bg-orange-100"><MapPin size={20}/>{services}</Link>
      <Link href="/shelters" className="flex items-center gap-3 p-4 rounded-xl bg-orange-50 border border-orange-200 hover:bg-orange-100"><Home size={20}/>{shelters}</Link>
    </div>}
    {local && <div className="grid gap-4 md:grid-cols-2">
      {groups.map(({title:label,icon:Icon,contacts}) => <section key={label[0]} className="rounded-xl border bg-white p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-bold text-lg mb-2"><Icon size={20} className="shrink-0 text-orange-700"/>{translate(label)}</h2>
        <ul className="divide-y">
          {contacts.map(([name,number])=><li key={number}>
            <a href={'tel:'+number.replaceAll(' ','')} className="flex flex-wrap gap-x-3 gap-y-1 items-center justify-between py-3 rounded hover:bg-orange-50">
              <span className="flex-1 basis-32">{translate(name)}</span>
              <span dir="ltr" className="inline-flex items-center gap-1.5 whitespace-nowrap text-orange-800 tabular-nums font-semibold"><Phone size={15} aria-hidden="true"/>{number}</span>
            </a>
          </li>)}
        </ul>
      </section>)}
    </div>}
    <section>
      <h2 className="font-bold text-xl mb-3">{translate(['Official websites','आधिकारिक वेबसाइटें','સત્તાવાર વેબસાઇટ્સ'])}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[...(local ? sites : []), ...worldwide.slice(line ? 0 : 1)].map(([label,agency,url])=><a href={url} key={url} target="_blank" rel="noopener noreferrer"
          className="rounded-xl bg-white p-4 border hover:border-orange-500 flex items-start justify-between gap-3">
          <span><strong className="block text-orange-800">{translate(label)}</strong><span lang="en" className="block text-xs mt-1 text-slate-600">{agency}</span></span>
          <ExternalLink size={17} className="shrink-0 mt-1 text-orange-700" aria-hidden="true"/>
        </a>)}
      </div>
    </section>
  </section>;
}
