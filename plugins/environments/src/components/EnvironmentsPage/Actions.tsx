import { useState } from 'react';
import { Button, Flex, Text, TextField } from '@backstage/ui';
import useAsyncRetry from 'react-use/esm/useAsyncRetry';
import { useEnvironmentsApi } from '../../data/api';
import { Environment } from '../../data/model';
import { Action, isActive, userName, Viewer } from '../../data/types';

type Props = {
  env: Environment;
  viewer: Viewer;
  deployEnabled: boolean;
  onChange: () => void;
};

/**
 * Buttons for what this user can do now. The backend enforces the same rules,
 * so this only decides what to show.
 */
export const Actions = ({ env, viewer, deployEnabled, onChange }: Props) => {
  const api = useEnvironmentsApi();
  const [note, setNote] = useState('');
  const [days, setDays] = useState('3');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const history = useAsyncRetry(
    () => api.history(env.id),
    [api, env.id, env.run?.status],
  );

  const mine = env.holder === viewer.ref;
  const mayRun =
    deployEnabled &&
    !env.lockedBy &&
    !isActive(env.run) &&
    (viewer.isAdmin || (!env.shared && mine));
  const can: Record<Action, boolean> = {
    deploy: mayRun,
    destroy: mayRun,
    allocate: !env.shared && !env.holder && !env.lockedBy,
    release: !!env.holder && (mine || viewer.isAdmin),
    lock: !env.lockedBy && (!env.holder || mine || viewer.isAdmin),
    unlock: !!env.lockedBy && (env.lockedBy === viewer.ref || viewer.isAdmin),
  };
  const available = (Object.keys(can) as Action[]).filter(a => can[a]);
  const length = Number(days);
  const validDays = Number.isInteger(length) && length >= 1 && length <= 30;

  const run = async (action: Action) => {
    // Destroy cannot be undone, so ask first
    if (
      action === 'destroy' &&
      // eslint-disable-next-line no-alert
      !window.confirm(`Destroy ${env.title}?`)
    ) {
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await api.act({
        environment: env.id,
        action,
        note,
        ...(action === 'allocate' && { days: length }),
      });
      setNote('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      // Reload even after a refusal: someone else may have changed it
      setBusy(false);
      history.retry();
      onChange();
    }
  };

  return (
    <Flex direction="column" gap="3" mt="4">
      {(can.allocate || can.lock) && (
        <Flex gap="3">
          {can.allocate && (
            <TextField
              aria-label="Days"
              placeholder="Days (1-30)"
              value={days}
              onChange={setDays}
            />
          )}
          <TextField
            aria-label="Note"
            placeholder="Note (optional)"
            value={note}
            onChange={setNote}
          />
        </Flex>
      )}
      <Flex gap="2">
        {available.map(action => (
          <Button
            key={action}
            variant={action === 'allocate' ? 'primary' : 'secondary'}
            isDisabled={busy || (action === 'allocate' && !validDays)}
            onPress={() => run(action)}
          >
            {action[0].toLocaleUpperCase('en-US') + action.slice(1)}
          </Button>
        ))}
        {!available.length && (
          <Text color="secondary">You cannot change this environment now.</Text>
        )}
      </Flex>
      {!deployEnabled && (
        <Text color="secondary">
          Deploy and destroy are off: no GitHub token is configured.
        </Text>
      )}
      {error && <Text role="alert">⚠ {error}</Text>}
      {!!history.value?.items.length && (
        <div>
          <Text weight="bold">History</Text>
          <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
            {history.value.items.map(h => (
              <li key={`${h.at}-${h.action}`}>
                <Text>
                  {new Date(h.at).toLocaleString()} · {userName(h.actor)} ·{' '}
                  {h.action}
                  {h.note ? ` · ${h.note}` : ''}
                </Text>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Flex>
  );
};
