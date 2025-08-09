"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import {
  Bug,
  LogOut,
  Plus,
  GitBranch,
  Github,
  ExternalLink,
  ArrowRight,
  CheckCircle,
  GitMerge,
  Cloud,
  Key,
  Shield,
  Eye,
  EyeOff,
} from "lucide-react";

// Firebase auth imports are loaded dynamically to ensure they only
// execute on the client. See `lib/firebaseConfig` for the config.
const { auth } = require("@/lib/firebaseConfig");
import { toast } from "sonner";

export default function ConnectRepositoryPage() {
  const [repoUrl, setRepoUrl] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [authMethod, setAuthMethod] = useState("token");
  const [authData, setAuthData] = useState({
    token: "",
    username: "",
    password: "",
    sshKey: "",
    deployKey: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const router = useRouter();

  // Track the authenticated Firebase user and list of repositories.
  // `authUser` will hold the current Firebase user if signed in.
  const [authUser, setAuthUser] = useState<any>(null);
  // List of repositories connected to the current user. Each
  // repository contains an id, url and privacy flag as returned by
  // the backend. See the original error-analyzer project for shape.
  const [repos, setRepos] = useState<Array<{ id: string; url: string; isPrivate: boolean }>>([]);
  // Whether we've finished the initial auth check. We don't want to
  // render the page until we know if the user is signed in or not.
  const [authCheckComplete, setAuthCheckComplete] = useState(false);
  // Track whether we're currently importing GitHub repositories via
  // OAuth. Used to display a loading state similar to the original
  // dashboard.
  const [isConnectingToGitHub, setIsConnectingToGitHub] = useState(false);

  // Access query parameters. We'll use this to extract the `code`
  // returned from GitHub after an OAuth flow completes.
  const searchParams = useSearchParams();

  // Remove mock user. We'll display the authenticated user's email
  // from Firebase (`authUser`) instead.

  const logout = () => {
    router.push("/login");
  };

  /**
   * Fetch the list of connected repositories for the currently
   * authenticated user from the backend. This mirrors the
   * `fetchRepos` function in the original dashboard. It requires
   * retrieving a Firebase ID token and passing it as a Bearer
   * token.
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

  /**
   * Listen for changes to the Firebase auth state. When the user
   * logs in or out we update the `authUser` state and fetch
   * repositories if they're authenticated. This replicates the
   * `onAuthStateChanged` logic in the original project.
   */
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      setAuthUser(user);
      setAuthCheckComplete(true);
      if (user) {
        await fetchRepos();
      }
    });
    return () => unsubscribe();
  }, []);

  /**
   * Handle GitHub OAuth redirect. When the user authorizes our
   * application via GitHub, GitHub redirects back with a `code`
   * query parameter. We exchange this code for an access token
   * through our backend (`/api/repository/oauth/github`), then
   * retrieve the user's repositories via the GitHub API, and
   * finally connect each repository in our backend. This effect
   * runs whenever the `code` parameter changes.
   */
  useEffect(() => {
    const code = searchParams.get("code");
    if (!code || typeof code !== "string") return;

    // Prevent handling the same code twice. GitHub may send the
    // same code during page refreshes. We store the handled code in
    // sessionStorage.
    const hasHandled = sessionStorage.getItem("github-code-handled");
    if (hasHandled === code) return;

    const handleGitHubRedirect = async () => {
      setIsConnectingToGitHub(true);
      try {
        // Step 1: Exchange code for access token
        const tokenRes = await fetch(
          "http://localhost:5294/api/repository/oauth/github",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code }),
          },
        );
        const tokenData = await tokenRes.json();
        const accessToken = tokenData.access_token;
        if (!accessToken) throw new Error("Access token not received");

        // Step 2: Save the GitHub token for the user in our backend
        const user = auth.currentUser;
        if (!user) throw new Error("User not logged in");
        const firebaseToken = await user.getIdToken();
        await fetch("http://localhost:5294/api/repository/github-token", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${firebaseToken}`,
          },
          body: JSON.stringify({ accessToken }),
        });

        // Step 3: Fetch the user's repositories from GitHub
        const ghRes = await fetch(
          "https://api.github.com/user/repos?visibility=all&affiliation=owner,collaborator,organization_member&per_page=100",
          {
            headers: {
              Authorization: `token ${accessToken}`,
              "User-Agent": "ErrorAnalyzerApp",
            },
          },
        );
        const ghRepos = await ghRes.json();
        // Step 4: Connect each repository via our backend
        for (const repo of ghRepos) {
          if (!repo.html_url || typeof repo.html_url !== "string") continue;
          await fetch("http://localhost:5294/api/repository/connect", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${firebaseToken}`,
            },
            body: JSON.stringify({
              RepoUrl: repo.html_url,
              IsPrivate: repo.private,
            }),
          });
        }
        // Mark this code as handled to avoid duplicate processing
        sessionStorage.setItem("github-code-handled", code);
        // Refresh the repository list
        await fetchRepos();
      } catch (err) {
        console.error("OAuth GitHub repo fetch failed:", err);
      } finally {
        setIsConnectingToGitHub(false);
      }
    };
    handleGitHubRedirect();
  }, [searchParams]);

  const handleConnectRepo = async () => {
    if (!repoUrl) {
      toast.error("Please enter a repository URL");
      return;
    }

    if (isPrivate) {
      if (authMethod === "token" && !authData.token) {
        toast.error("Please enter your access token");
        return;
      }
      if (
        authMethod === "credentials" &&
        (!authData.username || !authData.password)
      ) {
        toast.error("Please enter username and password");
        return;
      }
      if (authMethod === "ssh" && !authData.sshKey) {
        toast.error("Please enter your SSH private key");
        return;
      }
      if (authMethod === "deploy" && !authData.deployKey) {
        toast.error("Please enter your deploy key");
        return;
      }
    }

    setIsConnecting(true);

    try {
      // Ensure the user is authenticated
      const user = auth.currentUser;
      if (!user) {
        toast.error("You must be logged in to connect a repository.");
        setIsConnecting(false);
        return;
      }
      const firebaseToken = await user.getIdToken();

      // If private repository and a token is provided, save the
      // token via the backend. This matches the manual connect
      // workflow from the original dashboard.
      if (isPrivate && authMethod === "token" && authData.token) {
        await fetch("http://localhost:5294/api/repository/github-token", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${firebaseToken}`,
          },
          body: JSON.stringify({ accessToken: authData.token }),
        });
      }

      // Connect the repository through the backend. Note the
      // camelCase property names; the backend accepts both camelCase
      // and PascalCase as used in the original project.
      const res = await fetch("http://localhost:5294/api/repository/connect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${firebaseToken}`,
        },
        body: JSON.stringify({
          repoUrl: repoUrl,
          isPrivate: isPrivate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || "Failed to connect repository");
      }
      // Refresh repository list and indicate success
      await fetchRepos();
      setIsConnected(true);
      toast.success("Repository connected successfully!");
    } catch (error: any) {
      const message = error?.message || "Failed to connect repository.";
      toast.error(message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleContinueToDashboard = () => {
    router.push("/dashboard");
  };

  const handleConnectProvider = async (provider: string) => {
    try {
      // Redirect to the backend OAuth start endpoint. This matches
      // the implementation in the original dashboard where the
      // backend initiates the OAuth flow. Using an absolute
      // URL ensures the redirect works when deployed separately.
      const oauthEndpoint = `http://localhost:5294/api/repository/oauth/${provider
        .toLowerCase()
        .replace(" ", "-")}/start`;
      window.location.href = oauthEndpoint;
    } catch (error) {
      toast.error(`Failed to connect ${provider}. Please try again.`);
    }
  };

  // If authentication is still being checked, show a loading state
  if (!authCheckComplete) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-lg">⏳ Checking authentication...</p>
      </div>
    );
  }

  // If the user is not signed in, prompt them to log in
  if (!authUser) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-center p-4">
        <h1 className="text-2xl font-bold mb-4 text-red-600">
          🔒 You are not logged in.
        </h1>
        <p className="mb-6 text-gray-600">Please log in to connect a repository.</p>
        <Button onClick={() => router.push("/login")}>
          Go to Login
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="container mx-auto px-6 py-3 flex justify-between items-center">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="https://cdn.builder.io/api/v1/image/assets%2F1bd8d86b29ad404786a72aa4e9256603%2F0cfcae6ec48f422f902ef80dead4a59e?format=webp&width=800"
              alt="StackSeek Logo"
              className="h-12 w-auto"
            />
          </Link>

          <div className="flex items-center gap-4">
            <Avatar className="h-8 w-8">
              <AvatarImage src="" />
              <AvatarFallback>
                {authUser?.email?.charAt(0).toUpperCase() || "?"}
              </AvatarFallback>
            </Avatar>
            <span className="text-sm text-muted-foreground hidden sm:block">
              {authUser?.email || "Guest"}
            </span>
            <Button variant="ghost" size="icon" onClick={logout}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto">
          {/* Progress indicator */}
          <div className="mb-8">
            <div className="flex items-center justify-between text-sm text-muted-foreground mb-2">
              <span>Setup Progress</span>
              <span>{isConnected ? "2/2" : "1/2"}</span>
            </div>
            <Progress value={isConnected ? 100 : 50} className="h-2" />
          </div>

          {/* Welcome message */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-4">Welcome to StackSeek!</h1>
            <p className="text-lg text-muted-foreground">
              Let's connect your first repository to start analyzing errors
            </p>
          </div>

          {!isConnected ? (
            <div className="space-y-6">
              {/* Display a status message when connecting via GitHub OAuth */}
              {isConnectingToGitHub && (
                <div className="flex items-center space-x-2 bg-yellow-100 p-2 rounded my-4">
                  <span className="text-yellow-800 font-medium">
                    🔄 Connecting to GitHub...
                  </span>
                </div>
              )}
              {/* Provider Connect Options */}
              <Card>
                <CardHeader>
                  <CardTitle>Quick Setup with Git Providers</CardTitle>
                  <CardDescription>
                    Connect your Git provider account to automatically import
                    repositories
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Button
                    onClick={() => handleConnectProvider("GitHub")}
                    variant="outline"
                    className="h-12 justify-start"
                  >
                    <Github className="mr-3 h-5 w-5" />
                    <div className="text-left">
                      <div className="font-medium">GitHub</div>
                      <div className="text-xs text-muted-foreground">
                        github.com
                      </div>
                    </div>
                  </Button>

                  <Button
                    onClick={() => handleConnectProvider("GitLab")}
                    variant="outline"
                    className="h-12 justify-start"
                  >
                    <GitMerge className="mr-3 h-5 w-5 text-orange-500" />
                    <div className="text-left">
                      <div className="font-medium">GitLab</div>
                      <div className="text-xs text-muted-foreground">
                        gitlab.com
                      </div>
                    </div>
                  </Button>

                  <Button
                    onClick={() => handleConnectProvider("Bitbucket")}
                    variant="outline"
                    className="h-12 justify-start"
                  >
                    <GitBranch className="mr-3 h-5 w-5 text-blue-600" />
                    <div className="text-left">
                      <div className="font-medium">Bitbucket</div>
                      <div className="text-xs text-muted-foreground">
                        bitbucket.org
                      </div>
                    </div>
                  </Button>

                  <Button
                    onClick={() => handleConnectProvider("Azure DevOps")}
                    variant="outline"
                    className="h-12 justify-start"
                  >
                    <Cloud className="mr-3 h-5 w-5 text-blue-500" />
                    <div className="text-left">
                      <div className="font-medium">Azure DevOps</div>
                      <div className="text-xs text-muted-foreground">
                        dev.azure.com
                      </div>
                    </div>
                  </Button>
                </CardContent>
              </Card>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-background px-2 text-muted-foreground">
                    Or connect manually
                  </span>
                </div>
              </div>

              {/* Manual Connect Option */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Plus className="h-5 w-5" />
                    Connect Repository Manually
                  </CardTitle>
                  <CardDescription>
                    Add any public or private repository with comprehensive
                    authentication options
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="repo-url">Repository URL</Label>
                    <Input
                      id="repo-url"
                      placeholder="https://github.com/username/repository"
                      value={repoUrl}
                      onChange={(e) => setRepoUrl(e.target.value)}
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <Switch
                      id="private-repo"
                      checked={isPrivate}
                      onCheckedChange={setIsPrivate}
                    />
                    <Label htmlFor="private-repo">Private Repository</Label>
                  </div>

                  {isPrivate && (
                    <Card className="border-orange-200 bg-orange-50/30">
                      <CardHeader className="pb-4">
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <Shield className="h-5 w-5 text-orange-600" />
                          Private Repository Authentication
                        </CardTitle>
                        <CardDescription>
                          Choose your preferred authentication method for
                          accessing this private repository
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <Label>Authentication Method</Label>
                          <Select
                            value={authMethod}
                            onValueChange={setAuthMethod}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="token">
                                Personal Access Token (Recommended)
                              </SelectItem>
                              <SelectItem value="credentials">
                                Username & Password
                              </SelectItem>
                              <SelectItem value="ssh">
                                SSH Private Key
                              </SelectItem>
                              <SelectItem value="deploy">Deploy Key</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <Tabs value={authMethod} onValueChange={setAuthMethod}>
                          <TabsContent value="token" className="space-y-4 mt-4">
                            <div className="space-y-2">
                              <Label htmlFor="access-token">
                                Personal Access Token
                              </Label>
                              <Input
                                id="access-token"
                                type="password"
                                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                                value={authData.token}
                                onChange={(e) =>
                                  setAuthData((prev) => ({
                                    ...prev,
                                    token: e.target.value,
                                  }))
                                }
                              />
                              <p className="text-xs text-muted-foreground">
                                Create a token with repo permissions in your Git
                                provider settings
                              </p>
                            </div>
                          </TabsContent>

                          <TabsContent
                            value="credentials"
                            className="space-y-4 mt-4"
                          >
                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <Label htmlFor="username">Username</Label>
                                <Input
                                  id="username"
                                  placeholder="your-username"
                                  value={authData.username}
                                  onChange={(e) =>
                                    setAuthData((prev) => ({
                                      ...prev,
                                      username: e.target.value,
                                    }))
                                  }
                                />
                              </div>
                              <div className="space-y-2">
                                <Label htmlFor="password">Password</Label>
                                <div className="relative">
                                  <Input
                                    id="password"
                                    type={showPassword ? "text" : "password"}
                                    placeholder="your-password"
                                    value={authData.password}
                                    onChange={(e) =>
                                      setAuthData((prev) => ({
                                        ...prev,
                                        password: e.target.value,
                                      }))
                                    }
                                  />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                                    onClick={() =>
                                      setShowPassword(!showPassword)
                                    }
                                  >
                                    {showPassword ? (
                                      <EyeOff className="h-4 w-4" />
                                    ) : (
                                      <Eye className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              </div>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Note: Some providers require app passwords instead
                              of account passwords
                            </p>
                          </TabsContent>

                          <TabsContent value="ssh" className="space-y-4 mt-4">
                            <div className="space-y-2">
                              <Label htmlFor="ssh-key">SSH Private Key</Label>
                              <Textarea
                                id="ssh-key"
                                placeholder="-----BEGIN RSA PRIVATE KEY-----
MIIEpAIBAAKCAQEA..."
                                rows={6}
                                value={authData.sshKey}
                                onChange={(e) =>
                                  setAuthData((prev) => ({
                                    ...prev,
                                    sshKey: e.target.value,
                                  }))
                                }
                              />
                              <p className="text-xs text-muted-foreground">
                                Paste your SSH private key (make sure the public
                                key is added to your Git provider)
                              </p>
                            </div>
                          </TabsContent>

                          <TabsContent
                            value="deploy"
                            className="space-y-4 mt-4"
                          >
                            <div className="space-y-2">
                              <Label htmlFor="deploy-key">Deploy Key</Label>
                              <Textarea
                                id="deploy-key"
                                placeholder="ssh-rsa AAAAB3NzaC1yc2EAAAA..."
                                rows={4}
                                value={authData.deployKey}
                                onChange={(e) =>
                                  setAuthData((prev) => ({
                                    ...prev,
                                    deployKey: e.target.value,
                                  }))
                                }
                              />
                              <p className="text-xs text-muted-foreground">
                                Repository-specific deploy key (read-only
                                access)
                              </p>
                            </div>
                          </TabsContent>
                        </Tabs>

                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                          <div className="flex items-start gap-2">
                            <Key className="h-4 w-4 text-blue-600 mt-0.5" />
                            <div className="text-sm">
                              <p className="font-medium text-blue-800">
                                Security Notice
                              </p>
                              <p className="text-blue-700">
                                Your credentials are encrypted and securely
                                stored. We recommend using Personal Access
                                Tokens for better security.
                              </p>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  <Button
                    onClick={handleConnectRepo}
                    disabled={isConnecting}
                    className="w-full"
                    size="lg"
                  >
                    {isConnecting ? (
                      <>
                        <GitBranch className="mr-2 h-4 w-4 animate-pulse" />
                        Connecting Repository...
                      </>
                    ) : (
                      <>
                        <Plus className="mr-2 h-4 w-4" />
                        Connect Repository
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : (
            // Success state
            <Card className="border-green-200 bg-green-50/50">
              <CardContent className="p-8 text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="h-8 w-8 text-green-600" />
                </div>
                <h2 className="text-2xl font-bold mb-2">
                  Repository Connected!
                </h2>
                <p className="text-muted-foreground mb-6">
                  Your repository has been successfully connected. You can now
                  start analyzing errors.
                </p>

                <div className="bg-white rounded-lg p-4 mb-6 text-left">
                  <div className="flex items-center gap-3">
                    <GitBranch className="h-5 w-5 text-muted-foreground" />
                    <div className="flex-1">
                      <h3 className="font-semibold">
                        {repoUrl.split("/").pop() || "Repository"}
                      </h3>
                      <p className="text-sm text-muted-foreground">{repoUrl}</p>
                    </div>
                    <Button variant="ghost" size="sm" asChild>
                      <a
                        href={repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </Button>
                  </div>
                </div>

                <Button
                  onClick={handleContinueToDashboard}
                  size="lg"
                  className="w-full"
                >
                  Continue to Dashboard
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Skip option */}
          {!isConnected && (
            <div className="text-center mt-6">
              <Button
                variant="ghost"
                onClick={handleContinueToDashboard}
                className="text-muted-foreground"
              >
                Skip for now, I'll connect later
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
