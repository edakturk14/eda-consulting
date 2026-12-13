// Change this one origin and rebuild when moving domains. Keep internal links relative to the host.
export const origin = 'https://www.edaakturk.com';
export const studio = {
  name:'Push to Prod Studio',
  description:'We help technical teams explain their products, reach developers, and grow through technical content, developer education, and community programs.',
};
export const pages = [
  {id:'home', path:'/', navHref:'/#about', label:'About', title:studio.name, description:studio.description},
  {id:'experience', path:'/experience/', label:'Experience', title:'Eda Akturk’s Experience | Push to Prod Studio', description:'Explore the work of our founder, Eda Akturk, at Hyperlane, BuidlGuidl, the World Bank Group, Cisco, and GE.'},
  {id:'work', path:'/work/', label:'Projects', title:'Developer Programs, Demos & Talks | Push to Prod Studio', description:'Explore developer programs, product demos, talks, and workshops by our founder, Eda Akturk, including BuidlGuidl Batches, The Builder Show, and work at Hyperlane.'},
  {id:'release-brief', parent:'work', path:'/work/release-brief/', title:'Release Brief | Push to Prod Studio', description:'Turn a public GitHub repository, release, or pull request into a developer marketing brief with a launch checklist and sources.'},
  {id:'docs-readiness', parent:'work', path:'/work/docs-readiness/', title:'Docs Readiness Check | Push to Prod Studio', description:'Check a public documentation URL for llms.txt, clean Markdown, copy-paste quickstarts, page structure, and agent extras.'},
  {id:'writing', path:'/writing/', label:'Writing', title:'Writing by Eda Akturk | Push to Prod Studio', description:'Read articles and tutorials about AI, crypto, marketing, and technology by Eda Akturk. Browse selected writing and subscribe on Substack.'},
  {id:'work-with-me', path:'/work-with-us/', label:'Work with us', title:'Work with us | Push to Prod Studio', description:'Work with Push to Prod Studio on technical content, developer relations, product launches, developer onboarding, and hands-on training.'},
];
