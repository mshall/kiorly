jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

// findBy*/waitFor wait up to 10 s (condition-based; they return as soon as the condition holds). The 1 s default flaked on cold runs.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require("@testing-library/react-native").configure({ asyncUtilTimeout: 10_000 });
