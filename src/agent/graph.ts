
import { END, START, StateGraph } from "@langchain/langgraph";
import { ClinicAgentState, ClinicAgentStateType } from "@/agent/state";
import {
  executeToolsNode,
  respondOrClarifyNode,
  triageAndExtractNode,
  urgentEscalationNode,
  
} from "@/agent/nodes";

function routeAfterTriage(
  state: ClinicAgentStateType
): "urgent_escalation" | "execute_tools" | "respond_or_clarify" {
  if (state.urgencyLevel === "urgent_red_flag" || state.intent === "urgent_escalation") {
    return "urgent_escalation";
  }

  if (state.intent === "general_faq" || state.intent === "book_appointment") {
    return "execute_tools";
  }

  return "respond_or_clarify";
}

const workflow = new StateGraph(ClinicAgentState)
  .addNode("triage_and_extract", triageAndExtractNode)
  .addNode("urgent_escalation", urgentEscalationNode)
  .addNode("execute_tools", executeToolsNode)
  .addNode("respond_or_clarify", respondOrClarifyNode)
  .addEdge(START, "triage_and_extract")
  .addConditionalEdges("triage_and_extract", routeAfterTriage, {
    urgent_escalation: "urgent_escalation",
    execute_tools: "execute_tools",
    respond_or_clarify: "respond_or_clarify",
  })
  .addEdge("urgent_escalation", END)
  .addEdge("execute_tools", "respond_or_clarify")
  .addEdge("respond_or_clarify", END);

export const clinicTriageGraph = workflow.compile();

