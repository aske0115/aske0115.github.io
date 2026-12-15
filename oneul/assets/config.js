window.ONEUL_CONFIG = {
  version: '0.1.0',
  // Filled in on launch day: the Gumroad product id for the membership.
  // Leave productId null / verifyEnabled false until the product exists —
  // the pricing page then stores the key locally instead of calling the API.
  gumroad: {
    productId: null,
    verifyEnabled: false,
    verifyUrl: 'https://api.gumroad.com/v2/licenses/verify',
    monthlyUrl: '',
    yearlyUrl: '',
    bookUrl: ''
  }
};
