// Change this one origin and rebuild when moving domains. Keep internal links relative to the host.
export const origin = 'https://www.edaakturk.com';
export const brand = {name:'Push to Prod Studio'};
export const pages = [
  {id:'home', path:'/', navHref:'/#about', label:'About me', title:`${brand.name} — Technical Content & Developer Relations`, description:'Developer relations and technical content consulting for technical founders and teams: product education, developer onboarding, documentation and launches.'},
  {id:'experience', path:'/experience/', label:'Experience', title:'Developer Relations & Engineering Experience — Eda Akturk', description:'From engineering and enterprise technology to developer relations, product, and partner engineering. My experience at Hyperlane, BuidlGuidl, World Bank, Cisco, and GE.'},
  {id:'work', path:'/work/', label:'Projects', title:'Developer Programs, Demos & Technical Talks — Eda Akturk', description:'Developer programs, product demos, technical talks, and workshops by Eda Akturk. Explore BuidlGuidl Batches, The Builder Show, Hyperlane, and more.'},
  {id:'writing', path:'/writing/', label:'Writing', title:'Technical Writing & Developer Education — Eda Akturk', description:'Technical explainers, tutorials, and writing about AI, crypto, marketing, and technology by Eda Akturk. Read selected work and subscribe on Substack.'},
  {id:'work-with-me', path:'/work-with-me/', label:'Work with me', title:'Technical Content & Developer Relations Consulting — Eda Akturk', description:'Work with Eda Akturk on technical content, developer relations, product launches, developer onboarding and technical training for developer tools and AI products.'},
].map(page => page.id === 'home' ? page : {...page, title:`${page.title} | ${brand.name}`});
