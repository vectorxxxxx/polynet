/**
 * Autonomous Agents Module
 * Exports all autonomous agent functionality
 */

// Core agent engine and components
export * from './agent-engine';
// Export research strategies under a namespace to avoid duplicate-type
// re-export collisions with other modules that declare overlapping types.
export * as ResearchStrategies from './research-strategies';
// Export main autonomous agent classes explicitly to avoid exporting
// duplicate type names (AgentConfig, AgentPerformance) defined in
// multiple modules.
export * from './agent-factory';
export { AutonomousAgent, AutonomousAgentEngine } from './autonomous-agent-engine';

// Re-export existing Polyseer agents for compatibility
export * from './analyst';
export * from './critic';
export * from './driver-generator';
export * from './interval-optimizer';
export * from './orchestrator';
export * from './planner';
export * from './reporter';
export * from './researcher';

