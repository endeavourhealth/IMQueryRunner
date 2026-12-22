import { REPO } from "@endeavour/vue-library/enums";
import { parseApiResponse } from "@endeavour/vue-library/helpers";
import { type GithubRelease, GithubReleaseSchema } from "@endeavour/vue-library/models";

import z from "zod";

const API_URL = `${useRuntimeConfig().imapiUrl}github`;

const GithubService = {
  async getLatestRelease(repositoryName: REPO): Promise<GithubRelease> {
    const result = await $fetch(API_URL + "/public/githubLatest", {
      headers: { "Content-Type": "text/plain" },
      params: { repositoryName: repositoryName },
      method: "GET"
    });
    return parseApiResponse(result, GithubReleaseSchema);
  },

  async getAllReleases(repositoryName: REPO): Promise<GithubRelease[]> {
    const result = await $fetch(API_URL + "/public/githubAllReleases", {
      headers: { "Content-Type": "text/plain" },
      params: { repositoryName: repositoryName },
      method: "GET"
    });
    return parseApiResponse(result, z.array(GithubReleaseSchema));
  }
};

if (process.env.NODE_ENV !== "test") Object.freeze(GithubService);

export default GithubService;
