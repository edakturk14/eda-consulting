import {origin} from './site.mjs';
import {services} from './services.mjs';

export const identity = {
  name:'Eda Akturk',
  image:'/eda-akturk.jpeg',
  profiles:[
    'https://x.com/edatweets_',
    'https://www.linkedin.com/in/eda-akturk-a9624b105/',
    'https://github.com/edakturk14',
    'https://edatweets.substack.com/',
  ],
};
export const social = {
  image:'/assets/social/eda-akturk.png',
  alt:'Eda Akturk. I make complicated technology easier to understand.',
  width:1200,
  height:630,
};

export function structuredData(page) {
  const canonical = `${origin}${page.path}`;
  const personID = `${origin}/#person`;
  const websiteID = `${origin}/#website`;
  const serviceID = `${origin}/#professional-service`;
  const webpage = {
    '@type':['work', 'writing'].includes(page.id) ? 'CollectionPage' : 'WebPage',
    '@id':`${canonical}#webpage`,
    url:canonical,
    name:page.title,
    description:page.description,
    isPartOf:{'@id':websiteID},
    about:{'@id':personID},
  };
  const graph = [webpage];
  if (page.id === 'home') {
    webpage.mainEntity = {'@id':personID};
    graph.push({
      '@type':'WebSite', '@id':websiteID, url:`${origin}/`,
      name:identity.name, publisher:{'@id':personID},
    }, {
      '@type':'Person', '@id':personID, name:identity.name,
      url:`${origin}/`, image:`${origin}${identity.image}`,
      description:'I help technical teams with developer relations, technical content and product education.',
      sameAs:identity.profiles,
      mainEntityOfPage:{'@id':webpage['@id']},
    });
  }
  if (page.id === 'work-with-me') {
    webpage.mainEntity = {'@id':serviceID};
    graph.push({
      '@type':'ProfessionalService', '@id':serviceID,
      name:identity.name, url:canonical, description:page.description,
      image:`${origin}${social.image}`,
      hasOfferCatalog:{
        '@type':'OfferCatalog', name:'How we can work together',
        itemListElement:services.map(service => ({
          '@type':'Offer',
          itemOffered:{
            '@type':'Service', name:service.name, description:service.description,
            provider:{'@id':personID},
          },
        })),
      },
    });
  }
  // Raw-text script elements must not allow content to close the JSON-LD tag.
  return JSON.stringify({'@context':'https://schema.org', '@graph':graph}).replaceAll('<', '\\u003c');
}
