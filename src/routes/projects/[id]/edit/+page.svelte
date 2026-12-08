<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import { projectsApi, type ApiProject } from '$lib/api/projects.api';
  import ProjectEditorForm from '$lib/components/projects/ProjectEditorForm.svelte';
  import QuickProjectForm from '$lib/components/projects/QuickProjectForm.svelte';
  import { authState, t } from '$lib/stores';
  import { Alert, Button, Spinner } from '$ui';

  let ready = $state(false);
  let loadingProject = $state(true);
  let loadedProject = $state<ApiProject | null>(null);
  let loadError = $state<string | null>(null);
  const projectId = $derived($page.params.id ?? '');

  onMount(async () => {
    const ok = await ensureFreshSession();
    if (!ok || !authState.get().accessToken) {
      await goto('/login');
      return;
    }
    ready = true;
    if (!projectId) {
      loadingProject = false;
      loadError = 'Project ID is missing.';
      return;
    }
    try {
      loadedProject = await projectsApi.getById(projectId);
    } catch (err) {
      loadError =
        err instanceof ApiError ? err.message : 'Unable to load this project for editing.';
    } finally {
      loadingProject = false;
    }
  });
</script>

<svelte:head>
  <title>{$t.forms.editProject} · Collab47</title>
</svelte:head>

{#if !ready || loadingProject}
  <div class="flex min-h-[60vh] flex-col items-center justify-center gap-3">
    <Spinner size="lg" />
    <p class="text-sm font-medium text-slate-600">{$t.ui.loadingDashboard}</p>
  </div>
{:else if loadError || !loadedProject}
  <div class="mx-auto flex max-w-xl flex-col gap-4 px-4 py-12">
    <Alert tone="error" title="Could not open project editor">
      {loadError ?? 'Project not found.'}
    </Alert>
    <div>
      <Button variant="outline" href="/projects">Back to My Projects</Button>
    </div>
  </div>
{:else if loadedProject.projectFormat === 'quick'}
  <QuickProjectForm mode="edit" {projectId} initialProject={loadedProject} />
{:else if projectId}
  <ProjectEditorForm mode="edit" {projectId} />
{/if}
