import {
  getGetLayerZeroMessageStatusQueryKey,
  useGetLayerZeroMessageStatus,
  type LayerZeroScanMessage,
} from "@nullpools/api-client-react";

const TERMINAL_DESTINATION_STATES = new Set([
  "SUCCEEDED",
  "FAILED",
  "SIMULATION_REVERTED",
  "PAYLOAD_STORED",
]);

export default function LayerZeroStatus({ transactionHash }: { transactionHash: `0x${string}` }) {
  const { data, isError, isLoading } = useGetLayerZeroMessageStatus(transactionHash, {
    query: {
      queryKey: getGetLayerZeroMessageStatusQueryKey(transactionHash),
      staleTime: 8_000,
      refetchInterval: (query) => {
        const messages = query.state.data?.messages;
        return messages?.some((message) => !TERMINAL_DESTINATION_STATES.has(message.destinationStatus))
          ? 12_000
          : false;
      },
    },
  });

  if (isLoading) {
    return <small className="form-hint" role="status">Checking LayerZero Scan…</small>;
  }
  if (isError) {
    return <small className="form-hint" role="status">LayerZero Scan is unavailable. Refresh to retry.</small>;
  }

  const messages = data?.messages ?? [];
  if (messages.length === 0) {
    return <small className="form-hint" role="status">LayerZero Scan has not indexed a message for this transaction yet.</small>;
  }

  return (
    <div className="form-hint" data-testid={`layerzero-status-${transactionHash.slice(2, 10)}`}>
      {messages.map((message: LayerZeroScanMessage) => (
        <div key={message.guid}>
          <strong>LayerZero: {message.statusName}</strong>
          <small>
            Source {message.sourceStatus} · DVN {message.verificationStatus} · Commit {message.commitStatus}
            {" · "}Destination {message.destinationStatus}
          </small>
          <small>Message {message.guid.slice(0, 12)}…{message.guid.slice(-8)}</small>
        </div>
      ))}
      <small>LayerZero delivery does not confirm Starknet settlement or STRK20 private-note credit.</small>
    </div>
  );
}
