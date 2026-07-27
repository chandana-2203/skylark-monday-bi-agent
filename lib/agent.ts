import { analyseBoards } from "@/lib/analytics";
import { fetchBoardSnapshot, forgetCachedBoards } from "@/lib/monday";
import { narrateAnswer } from "@/lib/narrator";
import { getLlmConfig } from "@/lib/runtime";
import { AnalysisResponse, ResolvedConnection } from "@/lib/types";

export async function runAnalysis(question: string, connection: ResolvedConnection): Promise<AnalysisResponse> {
  forgetCachedBoards();
  const [dealsBoard, workOrdersBoard] = await Promise.all([
    fetchBoardSnapshot(connection.token, connection.dealsBoardId, connection.apiVersion),
    fetchBoardSnapshot(connection.token, connection.workOrdersBoardId, connection.apiVersion),
  ]);
  const analysis = analyseBoards(question, dealsBoard, workOrdersBoard);
  return analysis.kind === "answer" ? narrateAnswer(analysis, getLlmConfig()) : analysis;
}
