import { GitHubRunner } from './runner';

describe('GitHubRunner', () => {
  const make = (fetch: jest.Mock) =>
    new GitHubRunner({
      repository: 'o/r',
      workflow: 'environment.yml',
      ref: 'main',
      token: 't',
      fetch,
    });

  it('dispatches the workflow with its inputs', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    await make(fetch).start({ id: 'abc', environment: 'e', action: 'deploy' });

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(
      'https://api.github.com/repos/o/r/actions/workflows/environment.yml/dispatches',
    );
    expect(JSON.parse(init.body)).toEqual({
      ref: 'main',
      inputs: { environment: 'e', action: 'deploy', request_id: 'abc' },
    });
  });

  it('finds its run by request id and maps the status', async () => {
    const fetch = jest.fn().mockImplementation(async () =>
      Response.json({
        workflow_runs: [
          {
            display_title: 'deploy e [abc]',
            status: 'completed',
            conclusion: 'cancelled',
            html_url: 'u',
          },
        ],
      }),
    );
    expect(await make(fetch).progress('abc')).toEqual({
      status: 'failed',
      url: 'u',
    });
    expect(await make(fetch).progress('zzz')).toBeUndefined();
  });

  it('reports what GitHub said', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValue(
        Response.json({ message: 'Bad credentials' }, { status: 401 }),
      );
    await expect(make(fetch).progress('abc')).rejects.toThrow(
      '401: Bad credentials',
    );
  });
});
