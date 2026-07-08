export default {
  testDir: './tests',
  testMatch: /.*\.spec\.js/,
  fullyParallel: true,
  webServer: {
    command: 'python3 -m http.server 4321',
    url: 'http://localhost:4321',
    reuseExistingServer: true,
  },
  use: {
    baseURL: 'http://localhost:4321',
  },
};
