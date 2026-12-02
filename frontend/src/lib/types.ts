// Shapes returned by the HomeLabInfo API (camelCase JSON of the backend models/DTOs).

export interface NetworkDevice {
  id: number;
  ipAddress: string;
  hostName: string;
  macAddress: string;
  status: string;
  lastSeen: string;
  positionX?: number | null;
  positionY?: number | null;
}

/** GET /api/agents */
export interface VmAgent {
  id: number;
  name: string;
  endpointUrl: string;
  createdAt?: string;
  positionX?: number | null;
  positionY?: number | null;
}

/** GET /api/agents/{id} and POST /api/agents: includes the key the agent must be configured with. */
export interface AgentDetails {
  id: number;
  name: string;
  endpointUrl: string;
  publicKeyBase64: string;
  createdAt?: string;
}

/** Proxied from the agent's AgentPayloadDto via GET /api/agents/{id}/stats. */
export interface HostMetrics {
  cpuPercentage: number;
  memoryTotalMB: number;
  memoryUsedMB: number;
  diskTotalGB: number;
  diskUsedGB: number;
}

export interface DockerContainer {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
}

export interface AgentStats {
  host: HostMetrics;
  containers: DockerContainer[];
}
