import {origin, pages, studio} from './site.mjs';
import {services, questions} from './services.mjs';

export const identity = {
  name:'Eda Akturk',
  image:'/eda-akturk.jpeg',
  description:'Eda Akturk is the founder of Push to Prod Studio.',
  profiles:[
    'https://x.com/edatweets_',
    'https://www.linkedin.com/in/eda-akturk-a9624b105/',
    'https://github.com/edakturk14',
    'https://edatweets.substack.com/',
  ],
};
export const social = {
  image:'/assets/social/push-to-prod-wordmark.png',
  alt:'Push to Prod Studio. Making complicated technology easier to understand.',
  width:1200,
  height:630,
};

export function structuredData(page) {
  const canonical = `${origin}${page.path}`;
  const personID = `${origin}/#person`;
  const studioID = `${origin}/#organization`;
  const websiteID = `${origin}/#website`;
  const serviceID = `${origin}/#professional-service`;
  const webpage = {
    '@type':['work', 'writing'].includes(page.id) ? 'CollectionPage' : 'WebPage',
    '@id':`${canonical}#webpage`,
    url:canonical,
    name:page.title,
    description:page.description,
    inLanguage:'en',
    isPartOf:{'@id':websiteID},
    about:{'@id':['home', 'work-with-me', 'release-brief', 'docs-readiness'].includes(page.id) ? studioID : personID},
  };
  // Every route is understandable on its own, with the same linked identity.
  const graph = [webpage, {
      '@type':'WebSite', '@id':websiteID, url:`${origin}/`,
      name:studio.name, inLanguage:'en', publisher:{'@id':studioID},
    }, {
      '@type':'Organization', '@id':studioID, name:studio.name,
      url:`${origin}/`, description:studio.description, founder:{'@id':personID},
      mainEntityOfPage:{'@id':`${origin}/#webpage`},
    }, {
      '@type':'Person', '@id':personID, name:identity.name,
      url:`${origin}/#about`, image:`${origin}${identity.image}`,
      description:identity.description,
      sameAs:identity.profiles,
      affiliation:{'@id':studioID},
    }];
  if (page.id === 'home') webpage.mainEntity = {'@id':studioID};
  if (page.id === 'work-with-me') {
    webpage.mainEntity = {'@id':serviceID};
    const faqID = `${canonical}#services-faq-title`;
    webpage.hasPart = {'@id':faqID};
    graph.push({
      '@type':'Service', '@id':serviceID,
      name:studio.name, url:canonical, description:page.description,
      image:`${origin}${social.image}`,
      provider:{'@id':studioID},
      serviceType:services.map(service => service.name),
      hasOfferCatalog:{
        '@type':'OfferCatalog', name:'How we can work together',
        itemListElement:services.map(service => ({
          '@type':'Offer',
          itemOffered:{
            '@type':'Service', name:service.name, description:service.description,
            provider:{'@id':studioID},
          },
        })),
      },
    }, {
      '@type':'FAQPage', '@id':faqID,
      isPartOf:{'@id':webpage['@id']},
      mainEntity:questions.map(({question, answer}) => ({
        '@type':'Question', name:question,
        acceptedAnswer:{'@type':'Answer', text:answer},
      })),
    });
  }
  // Raw-text script elements must not allow content to close the JSON-LD tag.
  return JSON.stringify({'@context':'https://schema.org', '@graph':graph}).replaceAll('<', '\\u003c');
}

// A small optional reading guide, not a ranking signal or crawler permission.
// Reuse approved copy so it cannot drift into a separate marketing page.
export function llmsText() {
  return `# ${studio.name}\n\n> ${studio.description}\n\n## Services\n\n${services.map(service => `- [${service.name}](${origin}/work-with-us/#${service.id}): ${service.description}`).join('\n')}\n\n## Pages\n\n${pages.map(page => `- [${page.title}](${origin}${page.path}): ${page.description}`).join('\n')}\n\n## Founder profiles (${identity.name})\n\n${identity.profiles.map(url => `- [${new URL(url).hostname}](${url})`).join('\n')}\n`;
}
