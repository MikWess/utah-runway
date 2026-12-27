/* Everything you'll edit most often lives here. No build step: save and refresh. */
window.RUNWAY = {
  // Where every "Apply" button goes: the published Google Form.
  applyUrl: 'https://docs.google.com/forms/d/e/1FAIpQLScDLDGe7ovxZwExBW-zGBU9MpK5ZPapsptYJoHaBWGLynFtkw/viewform',
  // Where "Become a partner" buttons go.
  partnerUrl: 'https://www.linkedin.com/company/ut-runway/',
  linkedinUrl: 'https://www.linkedin.com/company/ut-runway/',

  // Drop image files in /photos and list them here. Empty slots render as placeholders.
  // { src: 'photos/dinner.jpg', caption: 'Founder dinner, Lehi' }
  photos: [],

  // Add partners as they confirm. `logo` is optional (falls back to the name in type).
  // { name: 'Acme Ventures', url: 'https://…', logo: 'partners/acme.svg' }
  partners: {
    housing: [{ name: 'University of Utah', url: 'https://www.utah.edu' }],
    flights: [],
    hosts: [],
    capital: [],
  },
};
