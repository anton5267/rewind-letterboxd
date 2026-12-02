module.exports = {
  ci: {
    collect: {
      numberOfRuns: 3,
      url: [
        "http://127.0.0.1:5174/uk/home",
        "http://127.0.0.1:5174/uk/films",
        "http://127.0.0.1:5174/uk/lists/discover",
      ],
      settings: {
        chromeFlags: "--no-sandbox",
      },
    },
    assert: {
      assertions: {
        "categories:accessibility": ["error", { minScore: 0.9 }],
        "categories:best-practices": ["error", { minScore: 0.9 }],
        "categories:performance": ["warn", { minScore: 0.9 }],
        "categories:seo": "off",
      },
    },
    upload: {
      target: "filesystem",
      outputDir: "./lighthouse-reports",
    },
  },
};
