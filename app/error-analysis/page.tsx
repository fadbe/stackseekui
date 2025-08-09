"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Bug,
  LogOut,
  Send,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Clock,
  Lightbulb,
  Code,
  FileText,
} from "lucide-react";
import { toast } from "sonner";

// Define the shape of a repository returned from the backend.
// Each repository has an id, url and privacy flag. This mirrors
// the structure used in the original error-analyzer project.
interface Repo {
  id: string;
  url: string;
  isPrivate: boolean;
}

// The analysis result returned by our backend. We include
// additional fields (e.g. codeExample, relatedFiles) to match
// the layout of this page. Most of these fields are derived
// locally from the API response, since the backend does not
// currently provide them.
interface AnalysisResult {
  id: string;
  errorType: string;
  severity: "low" | "medium" | "high";
  summary: string;
  description: string;
  suggestions: string[];
  codeExample?: string;
  relatedFiles: string[];
  timestamp: string;
}

export default function ErrorAnalysisPage() {
  // Form state for error analysis. Users select a repository and
  // provide an error message or stack trace. We include a
  // `context` field for future expansion even though the backend
  // does not currently use it.
  const [errorForm, setErrorForm] = useState({
    repository: "",
    errorMessage: "",
    stackTrace: "",
    context: "",
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(
    null,
  );

  // Track the authenticated Firebase user. We dynamically import
  // Firebase to ensure it only runs on the client. See
  // `lib/firebaseConfig.ts` for the configuration.
  const { auth } = require("@/lib/firebaseConfig");
  const {
    onAuthStateChanged,
    signOut: firebaseSignOut,
  } = require("firebase/auth");

  // We'll use these state variables to manage authentication and
  // repository data. `authUser` holds the current Firebase user,
  // `authCheckComplete` indicates whether the auth status has been
  // resolved, and `repos` contains the list of connected
  // repositories.
  const [authUser, setAuthUser] = useState<any>(null);
  const [authCheckComplete, setAuthCheckComplete] = useState(false);
  const [repos, setRepos] = useState<Repo[]>([]);

  /**
   * Fetch the list of repositories connected for the current user.
   * This mirrors the fetch logic from the original dashboard.
   * We require a Firebase ID token and then query our backend
   * endpoint `/api/repository/user` to retrieve the repos. If
   * there's an error we log it to the console; UI feedback is
   * provided elsewhere.
   */
  const fetchRepos = async () => {
    try {
      const user = auth.currentUser;
      if (!user) return;
      const token = await user.getIdToken();
      const res = await fetch("http://localhost:5294/api/repository/user", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        console.error("Failed to fetch repositories");
        return;
      }
      const text = await res.text();
      const data = JSON.parse(text);
      setRepos(data || []);
    } catch (err) {
      console.error("Error fetching repositories:", err);
    }
  };

  // Monitor authentication state. Once we know whether the user
  // is authenticated, we update local state and fetch repos if
  // applicable. This is similar to other pages in this app.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthCheckComplete(true);
      if (user) {
        await fetchRepos();
      }
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Sign the user out. This will call our backend to delete the
   * user's data (`/api/repository/delete-user-data`), sign out of
   * Firebase, and then navigate to the login page. We use this
   * instead of the stubbed `logout` to replicate the old project.
   */
  const logout = async () => {
    try {
      const user = auth.currentUser;
      if (!user) {
        // If no user, just redirect to login
        window.location.href = "/login";
        return;
      }
      const token = await user.getIdToken();
      // Delete backend data
      await fetch("http://localhost:5294/api/repository/delete-user-data", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      // Sign out of Firebase
      await firebaseSignOut(auth);
      window.location.href = "/login";
    } catch (error) {
      console.error("Sign out failed:", error);
      toast.error("Error signing out. Please try again.");
    }
  };

  /**
   * Handle the error submission. When the user submits an error,
   * we validate inputs, then retrieve the GitHub token for the
   * user from our backend. We extract the owner and repository
   * name from the selected repository URL and build the payload
   * expected by the analysis service (`/analyze-error`). Upon
   * success we convert the response into our local AnalysisResult
   * structure. Errors are displayed via toast notifications.
   */
  const handleSubmitError = async () => {
    if (!errorForm.repository || !errorForm.errorMessage) {
      toast.error("Please fill in repository and error message");
      return;
    }

    setIsAnalyzing(true);

    try {
      // Look up the selected repository from our list
      const repo = repos.find((r) => r.id === errorForm.repository);
      if (!repo || !repo.url) {
        toast.error("Please select a valid repository to analyze");
        setIsAnalyzing(false);
        return;
      }

      // Ensure user is signed in
      const currentUser = auth.currentUser;
      if (!currentUser) {
        toast.error("You must be logged in to perform analysis");
        setIsAnalyzing(false);
        return;
      }
      const firebaseToken = await currentUser.getIdToken();

      // Retrieve the stored GitHub access token from the backend
      const tokenRes = await fetch(
        "http://localhost:5294/api/repository/github-token",
        {
          headers: { Authorization: `Bearer ${firebaseToken}` },
        },
      );
      const tokenJson = await tokenRes.json();
      const githubToken = tokenJson.token;
      if (!githubToken) {
        toast.error("GitHub token not found. Please connect your repository first.");
        setIsAnalyzing(false);
        return;
      }

      // Extract owner and repository name from URL (e.g. https://github.com/{owner}/{repo})
      const urlParts = repo.url.split("/");
      const repo_owner = urlParts[3];
      const repo_name = urlParts[4];
      if (!repo_owner || !repo_name) {
        toast.error("Could not parse repository owner and name from URL");
        setIsAnalyzing(false);
        return;
      }

      // Build the payload for the analysis service
      const payload = {
        stack_trace: errorForm.errorMessage.trim(),
        repo_owner,
        repo_name,
        github_token: githubToken,
        output_file_name: "analysis_report_from_api.json",
        force_index: false,
      };

      const response = await fetch("http://localhost:8000/analyze-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Analysis service error: ${errorText || response.statusText}`,
        );
      }
      const apiResult = await response.json();
      // Convert API result into our AnalysisResult shape. We default
      // severity to medium since the backend does not provide it.
      const converted: AnalysisResult = {
        id: new Date().toISOString(),
        errorType: "Analysis", // not provided by backend; generic label
        severity: "medium",
        summary:
          apiResult?.analysis?.root_cause_analysis || "AI analysis completed",
        description:
          (apiResult?.analysis?.error_location || "") +
          (apiResult?.analysis?.execution_path
            ? `\n${apiResult.analysis.execution_path}`
            : ""),
        suggestions: [
          ...((apiResult?.analysis?.replication_steps as string[]) || []),
          apiResult?.analysis?.suggested_fix || "",
        ].filter(Boolean),
        // We don't currently receive code examples or related files
        codeExample: undefined,
        relatedFiles: [],
        timestamp: new Date().toISOString(),
      };
      setAnalysisResult(converted);
      toast.success("Error analysis completed!");
    } catch (err: any) {
      console.error("Error during analysis:", err);
      const message = err?.message || "Error during analysis";
      toast.error(message);
      setAnalysisResult(null);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleNewAnalysis = () => {
    setAnalysisResult(null);
    setErrorForm({
      repository: "",
      errorMessage: "",
      stackTrace: "",
      context: "",
    });
  };


                <div className="space-y-2">
                  <Label htmlFor="error-message">Error Message</Label>
                  <Input
                    id="error-message"
                    placeholder="TypeError: Cannot read property 'name' of null"
                    value={errorForm.errorMessage}
                    onChange={(e) =>
                      setErrorForm((prev) => ({
                        ...prev,
                        errorMessage: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="stack-trace">Stack Trace (Optional)</Label>
                  <Textarea
                    id="stack-trace"
                    placeholder="Paste your stack trace here..."
                    rows={6}
                    value={errorForm.stackTrace}
                    onChange={(e) =>
                      setErrorForm((prev) => ({
                        ...prev,
                        stackTrace: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="context">Additional Context (Optional)</Label>
                  <Textarea
                    id="context"
                    placeholder="Describe what you were trying to do when the error occurred..."
                    rows={3}
                    value={errorForm.context}
                    onChange={(e) =>
                      setErrorForm((prev) => ({
                        ...prev,
                        context: e.target.value,
                      }))
                    }
                  />
                </div>

                <Button
                  onClick={handleSubmitError}
                  disabled={isAnalyzing}
                  className="w-full"
                >
                  {isAnalyzing ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Analyzing Error...
                    </>
                  ) : (
                    <>
                      <Send className="mr-2 h-4 w-4" />
                      Analyze Error
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          // Analysis Results
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-2xl font-bold mb-2">Analysis Results</h2>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      analysisResult.severity === "high"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {analysisResult.severity} severity
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    {new Date(analysisResult.timestamp).toLocaleString()}
                  </span>
                </div>
              </div>
              <Button onClick={handleNewAnalysis} variant="outline">
                New Analysis
              </Button>
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
              {/* Main Analysis */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border bg-card/50 backdrop-blur">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-warning" />
                      Error Summary
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <h3 className="font-semibold text-lg mb-2">
                      {analysisResult.summary}
                    </h3>
                    <p className="text-muted-foreground">
                      {analysisResult.description}
                    </p>
                  </CardContent>
                </Card>

                <Card className="border bg-card/50 backdrop-blur">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Lightbulb className="h-5 w-5 text-warning" />
                      Suggested Solutions
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-3">
                      {analysisResult.suggestions.map((suggestion, index) => (
                        <li key={index} className="flex items-start gap-3">
                          <CheckCircle className="h-5 w-5 text-success mt-0.5 flex-shrink-0" />
                          <span>{suggestion}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>

                <Card className="border bg-card/50 backdrop-blur">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Code className="h-5 w-5 text-primary" />
                      Code Example
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <pre className="bg-muted p-4 rounded-lg overflow-x-auto text-sm">
                      <code>{analysisResult.codeExample}</code>
                    </pre>
                  </CardContent>
                </Card>
              </div>

              {/* Sidebar */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="h-5 w-5" />
                      Related Files
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {analysisResult.relatedFiles.map((file, index) => (
                      <div
                        key={index}
                        className="p-2 bg-muted rounded text-sm font-mono"
                      >
                        {file}
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Quick Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Button variant="outline" className="w-full justify-start">
                      <FileText className="mr-2 h-4 w-4" />
                      Export Report
                    </Button>
                    <Button variant="outline" className="w-full justify-start">
                      <RefreshCw className="mr-2 h-4 w-4" />
                      Re-analyze
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
