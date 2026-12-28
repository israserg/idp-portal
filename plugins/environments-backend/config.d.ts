export interface Config {
  environments?: {
    /** The GitHub Actions workflow that deploys and destroys */
    github?: {
      /** owner/name */
      repository?: string;
      /** File name in .github/workflows */
      workflow?: string;
      ref?: string;
      /**
       * Token with "Actions: read and write" on the repository
       * @visibility secret
       */
      token?: string;
    };
  };
}
