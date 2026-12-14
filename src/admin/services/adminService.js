// src/admin/services/adminService.js
// Admin Service Layer for Launchpad 2.0
// Covers all 8 Core Admin Features with Supabase live integration + safe memory store fallback

import { supabase, isSupabaseConfigured, mockStore, toUuid } from '../../config/supabase.js';
import crypto from 'crypto';

// Safe UUID Generator
export function generateUuid() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}

// Slug Generator
export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export const adminService = {
  // ==========================================================================
  // 1. OPPORTUNITIES TRACKING & APPLICANTS
  // ==========================================================================
  getOpportunities: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('opportunities').select('*');

        if (filters.category && filters.category !== 'all') {
          query = query.eq('category', filters.category);
        }
        if (filters.verified !== undefined && filters.verified !== '') {
          query = query.eq('verified', filters.verified === 'true' || filters.verified === true);
        }
        if (filters.isActive !== undefined && filters.isActive !== '') {
          query = query.eq('is_active', filters.isActive === 'true' || filters.isActive === true);
        }
        if (filters.roleCategory) {
          query = query.eq('role_category', filters.roleCategory);
        }
        if (filters.search) {
          query = query.or(`title.ilike.%${filters.search}%,company.ilike.%${filters.search}%,description.ilike.%${filters.search}%`);
        }

        query = query.order('created_at', { ascending: false });

        const [oppsRes, appsRes] = await Promise.all([
          query,
          supabase.from('applicants').select('*')
        ]);

        if (!oppsRes.error && Array.isArray(oppsRes.data)) {
          const appsByOpp = {};
          (appsRes.data || []).forEach((a) => {
            const keys = [String(a.opportunity_id || ''), String(a.opportunity_slug || '')].filter(Boolean);
            keys.forEach((k) => {
              if (!appsByOpp[k]) appsByOpp[k] = [];
              appsByOpp[k].push(a);
            });
          });

          return oppsRes.data.map((opp) => {
            const oppApps = appsByOpp[String(opp.id)] || appsByOpp[String(opp.slug)] || [];
            return {
              ...opp,
              applicants: oppApps,
              applicant_count: oppApps.length,
              active_applicants: oppApps.filter((a) => a.status !== 'rejected').length,
            };
          });
        }
        if (oppsRes.error) console.warn('[AdminService] Supabase getOpportunities error:', oppsRes.error.message);
      } catch (err) {
        console.warn('[AdminService] getOpportunities exception:', err.message);
      }
    }

    // Fallback: Mock Store
    let opps = [...(mockStore.opportunities || [])];
    if (filters.category && filters.category !== 'all') {
      opps = opps.filter((o) => o.category === filters.category);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      opps = opps.filter((o) => (o.title || '').toLowerCase().includes(q) || (o.company || '').toLowerCase().includes(q));
    }
    return opps.map((opp) => ({
      ...opp,
      applicant_count: Array.isArray(opp.applicants) ? opp.applicants.length : 0,
      active_applicants: Array.isArray(opp.applicants)
        ? opp.applicants.filter((a) => a.status !== 'rejected').length
        : 0,
    }));
  },

  getOpportunityById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let query = supabase.from('opportunities').select('*');
        if (isUuid) {
          query = query.eq('id', id);
        } else {
          query = query.or(`id.eq.${toUuid(id)},slug.eq.${id}`);
        }
        const [oppRes, appsRes] = await Promise.all([
          query.maybeSingle(),
          supabase.from('applicants').select('*')
        ]);
        if (!oppRes.error && oppRes.data) {
          const opp = oppRes.data;
          const oppApps = (appsRes.data || []).filter((a) =>
            String(a.opportunity_id) === String(opp.id) || String(a.opportunity_slug) === String(opp.slug)
          );
          return {
            ...opp,
            applicants: oppApps,
            applicant_count: oppApps.length,
            active_applicants: oppApps.filter((a) => a.status !== 'rejected').length,
          };
        }
      } catch (err) {
        console.warn('[AdminService] getOpportunityById exception:', err.message);
      }
    }
    return (mockStore.opportunities || []).find((o) => o.id === id || o.slug === id) || null;
  },

  createOpportunity: async (data) => {
    const slug = data.slug ? slugify(data.slug) : slugify(`${data.title}-${data.company}-${Date.now().toString().slice(-4)}`);
    const oppRecord = {
      slug,
      posted_by: data.posted_by ? toUuid(data.posted_by) : null,
      title: data.title,
      company: data.company,
      company_name: data.company_name || data.company,
      company_tagline: data.company_tagline || '',
      location: data.location || 'Remote',
      logo_text: data.logo_text || (data.company ? data.company.slice(0, 2).toUpperCase() : 'LP'),
      logo_bg: data.logo_bg || 'bg-slate-100 text-slate-800',
      verified: Boolean(data.verified),
      escrow: data.escrow || '₹35,000',
      description: data.description || '',
      category: data.category || 'in-progress',
      sprint_scope: data.sprint_scope || '4-Day Sprint Scope',
      hours_weekly: data.hours_weekly || '8–10 hrs / wk',
      skill_tag: data.skill_tag || 'General',
      employees: data.employees || '5-15 Employees',
      job_title: data.job_title || data.title,
      work_type: data.work_type || 'Remote',
      role_category: data.role_category || 'Engineering',
      requirements: Array.isArray(data.requirements) ? data.requirements : [],
      perks: Array.isArray(data.perks) ? data.perks : ['Direct Milestone Stipend', 'Founder Mentorship'],
      is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
    };

    if (isSupabaseConfigured) {
      try {
        const { data: created, error } = await supabase
          .from('opportunities')
          .insert(oppRecord)
          .select('*, applicants(*)')
          .single();
        if (!error && created) return created;
        if (error) console.warn('[AdminService] createOpportunity error:', error.message);
      } catch (err) {
        console.warn('[AdminService] createOpportunity exception:', err.message);
      }
    }

    const fallbackRecord = {
      ...oppRecord,
      id: generateUuid(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      applicants: [],
    };
    mockStore.opportunities = [fallbackRecord, ...(mockStore.opportunities || [])];
    return fallbackRecord;
  },

  updateOpportunity: async (id, data) => {
    const updatePayload = {
      ...data,
      updated_at: new Date().toISOString(),
    };
    delete updatePayload.id;
    delete updatePayload.applicants;

    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let query = supabase.from('opportunities').update(updatePayload);
        query = isUuid ? query.eq('id', id) : query.eq('slug', id);
        const { data: updated, error } = await query.select('*, applicants(*)').single();
        if (!error && updated) return updated;
        if (error) console.warn('[AdminService] updateOpportunity error:', error.message);
      } catch (err) {
        console.warn('[AdminService] updateOpportunity exception:', err.message);
      }
    }

    // Mock store fallback
    const opp = (mockStore.opportunities || []).find((o) => o.id === id || o.slug === id);
    if (opp) {
      Object.assign(opp, updatePayload);
      return opp;
    }
    return null;
  },

  deleteOpportunity: async (id, hardDelete = false) => {
    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        if (hardDelete) {
          const query = isUuid ? supabase.from('opportunities').delete().eq('id', id) : supabase.from('opportunities').delete().eq('slug', id);
          const { error } = await query;
          if (!error) return { deleted: true, id };
        } else {
          // Soft delete
          const query = isUuid
            ? supabase.from('opportunities').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', id)
            : supabase.from('opportunities').update({ is_active: false, updated_at: new Date().toISOString() }).eq('slug', id);
          const { error } = await query;
          if (!error) return { deactivated: true, id };
        }
      } catch (err) {
        console.warn('[AdminService] deleteOpportunity exception:', err.message);
      }
    }

    // Mock store
    const idx = (mockStore.opportunities || []).findIndex((o) => o.id === id || o.slug === id);
    if (idx !== -1) {
      if (hardDelete) {
        mockStore.opportunities.splice(idx, 1);
        return { deleted: true, id };
      } else {
        mockStore.opportunities[idx].is_active = false;
        return { deactivated: true, id };
      }
    }
    return { deleted: true, id };
  },

  // Applicants Tracking
  getApplicants: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('applicants').select('*');

        if (filters.opportunity_id) {
          query = query.eq('opportunity_id', filters.opportunity_id);
        }
        if (filters.status && filters.status !== 'all') {
          query = query.eq('status', filters.status);
        }
        if (filters.stage) {
          query = query.eq('stage', Number(filters.stage));
        }
        if (filters.search) {
          query = query.or(`name.ilike.%${filters.search}%,role.ilike.%${filters.search}%,proposal.ilike.%${filters.search}%`);
        }

        query = query.order('created_at', { ascending: false });

        const [appsRes, oppsRes] = await Promise.all([
          query,
          supabase.from('opportunities').select('id, title, company, slug')
        ]);

        if (!appsRes.error && Array.isArray(appsRes.data)) {
          const oppMap = {};
          (oppsRes.data || []).forEach((o) => {
            oppMap[String(o.id)] = o;
            if (o.slug) oppMap[String(o.slug)] = o;
          });
          return appsRes.data.map((app) => ({
            ...app,
            opportunity: oppMap[String(app.opportunity_id)] || oppMap[String(app.opportunity_slug)] || {
              id: app.opportunity_id,
              title: 'Launchpad Opportunity',
              company: 'Cohort Startup',
              slug: app.opportunity_slug || '',
            },
          }));
        }
      } catch (err) {
        console.warn('[AdminService] getApplicants exception:', err.message);
      }
    }

    // Mock fallback
    let allApps = [];
    (mockStore.opportunities || []).forEach((o) => {
      (o.applicants || []).forEach((a) => {
        allApps.push({ ...a, opportunity: { id: o.id, title: o.title, company: o.company, slug: o.slug } });
      });
    });
    if (filters.status && filters.status !== 'all') {
      allApps = allApps.filter((a) => a.status === filters.status);
    }
    return allApps;
  },

  getApplicantById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const [appRes, oppsRes] = await Promise.all([
          supabase.from('applicants').select('*').eq('id', id).maybeSingle(),
          supabase.from('opportunities').select('*')
        ]);
        if (!appRes.error && appRes.data) {
          const app = appRes.data;
          const opp = (oppsRes.data || []).find((o) =>
            String(o.id) === String(app.opportunity_id) || String(o.slug) === String(app.opportunity_slug)
          );
          return {
            ...app,
            opportunity: opp || null,
          };
        }
      } catch (err) {
        console.warn('[AdminService] getApplicantById exception:', err.message);
      }
    }
    for (const opp of (mockStore.opportunities || [])) {
      const app = (opp.applicants || []).find((a) => a.id === id || a.applicant_id === id);
      if (app) return { ...app, opportunity: opp };
    }
    return null;
  },

  updateApplicantStatus: async (applicantId, { status, stage, status_label, recruiter_note }) => {
    const updateData = {};
    if (status) updateData.status = status;
    if (stage !== undefined) updateData.stage = Number(stage);
    if (status_label) updateData.status_label = status_label;
    if (recruiter_note !== undefined) updateData.recruiter_note = recruiter_note;

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('applicants')
          .update(updateData)
          .eq('id', applicantId)
          .select('*, opportunity:opportunities(id, title, company)')
          .single();
        if (!error && data) return data;
        if (error) console.warn('[AdminService] updateApplicantStatus error:', error.message);
      } catch (err) {
        console.warn('[AdminService] updateApplicantStatus exception:', err.message);
      }
    }

    // Mock fallback
    for (const opp of (mockStore.opportunities || [])) {
      const app = (opp.applicants || []).find((a) => a.id === applicantId || a.applicant_id === applicantId);
      if (app) {
        Object.assign(app, updateData);
        return app;
      }
    }
    return { id: applicantId, ...updateData };
  },

  // ==========================================================================
  // 2. IDEA EVALUATION AND MANAGEMENT (FOUNDER ACCESS)
  // ==========================================================================
  getIdeas: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('idea_submissions').select('*');

        if (filters.status && filters.status !== 'all') {
          query = query.eq('status', filters.status);
        }
        if (filters.search) {
          query = query.or(`full_name.ilike.%${filters.search}%,email.ilike.%${filters.search}%,solution_description.ilike.%${filters.search}%,problem_statement.ilike.%${filters.search}%`);
        }
        if (filters.painLevel) {
          query = query.gte('pain_level', Number(filters.painLevel));
        }

        query = query.order('created_at', { ascending: false });

        const [ideasRes, usersRes] = await Promise.all([
          query,
          supabase.from('users').select('id, name, email, role, avatar, project_name')
        ]);

        if (!ideasRes.error && Array.isArray(ideasRes.data)) {
          const userMap = {};
          (usersRes.data || []).forEach((u) => {
            if (u.id) userMap[String(u.id)] = u;
            if (u.email) userMap[u.email.toLowerCase()] = u;
          });
          return ideasRes.data.map((idea) => ({
            ...idea,
            user: (idea.user_id && userMap[String(idea.user_id)]) || (idea.email && userMap[idea.email.toLowerCase()]) || null,
          }));
        }
      } catch (err) {
        console.warn('[AdminService] getIdeas exception:', err.message);
      }
    }

    let ideas = [...(mockStore.ideas || [])];
    if (filters.status && filters.status !== 'all') {
      ideas = ideas.filter((i) => i.status === filters.status);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      ideas = ideas.filter((i) => (i.full_name || i.fullName || '').toLowerCase().includes(q) || (i.email || '').toLowerCase().includes(q));
    }
    return ideas;
  },

  getIdeaById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const [ideaRes, usersRes] = await Promise.all([
          supabase.from('idea_submissions').select('*').eq('id', id).maybeSingle(),
          supabase.from('users').select('id, name, email, role, avatar, project_name, cohort_day, track, skills')
        ]);
        if (!ideaRes.error && ideaRes.data) {
          const idea = ideaRes.data;
          const user = (usersRes.data || []).find((u) =>
            (idea.user_id && String(u.id) === String(idea.user_id)) || (idea.email && u.email?.toLowerCase() === idea.email?.toLowerCase())
          );
          return { ...idea, user: user || null };
        }
      } catch (err) {
        console.warn('[AdminService] getIdeaById exception:', err.message);
      }
    }
    return (mockStore.ideas || []).find((i) => i.id === id || i.submission_id === id) || null;
  },

  updateIdeaStatus: async (id, { status, recruiter_note, evaluation_notes }) => {
    const updateData = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (recruiter_note || evaluation_notes) {
      updateData.past_build_note = recruiter_note || evaluation_notes;
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('idea_submissions')
          .update(updateData)
          .eq('id', id)
          .select('*, user:users(id, name, email, role)')
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] updateIdeaStatus exception:', err.message);
      }
    }

    const idea = (mockStore.ideas || []).find((i) => i.id === id);
    if (idea) {
      Object.assign(idea, updateData);
      return idea;
    }
    return { id, status };
  },

  /**
   * Grant Founder Access
   * Accepts the idea, creates or upgrades the user's role to 'Founder',
   * assigns project_name, cohort_day, and links user_id.
   */
  grantFounderAccess: async (ideaId, options = {}) => {
    // 1. Fetch Idea
    const idea = await adminService.getIdeaById(ideaId);
    if (!idea) {
      throw new Error(`Idea submission with ID ${ideaId} not found.`);
    }

    const founderEmail = idea.email;
    const founderName = idea.full_name || idea.fullName || 'Cohort Founder';
    const projectName = options.projectName || idea.solution_description?.slice(0, 40) || 'Launchpad Venture';
    const cohortDay = options.cohortDay ? Number(options.cohortDay) : 8; // Default to Phase 2 active sprint
    const track = options.track || 'Engineering';
    const skills = Array.isArray(idea.skills) ? idea.skills : ['Fullstack', 'System Design'];

    let targetUserId = idea.user_id || idea.userId;

    if (isSupabaseConfigured) {
      try {
        // Find user by email or ID
        let existingUser = null;
        if (targetUserId) {
          const { data } = await supabase.from('users').select('*').eq('id', targetUserId).maybeSingle();
          existingUser = data;
        }
        if (!existingUser && founderEmail) {
          const { data } = await supabase.from('users').select('*').eq('email', founderEmail).maybeSingle();
          existingUser = data;
        }

        if (existingUser) {
          targetUserId = existingUser.id;
          // Upgrade user to Founder
          await supabase.from('users').update({
            role: 'Founder',
            project_name: projectName,
            cohort_day: cohortDay,
            track,
            skills: skills.length > 0 ? skills : existingUser.skills,
            headline: `Founder @ ${projectName} | Cohort 12`,
            updated_at: new Date().toISOString(),
          }).eq('id', targetUserId);
        } else {
          // Create new user profile for founder
          targetUserId = generateUuid();
          await supabase.from('users').insert({
            id: targetUserId,
            name: founderName,
            email: founderEmail,
            role: 'Founder',
            project_name: projectName,
            cohort_day: cohortDay,
            track,
            skills,
            avatar: founderName.slice(0, 2).toUpperCase(),
            headline: `Founder @ ${projectName} | Cohort 12`,
            bio: idea.origin_story || idea.problem_statement || 'Building high-leverage products.',
          });
        }

        // Update idea submission status to 'accepted' and bind user_id
        const { data: updatedIdea } = await supabase
          .from('idea_submissions')
          .update({
            status: 'accepted',
            user_id: targetUserId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', ideaId)
          .select('*, user:users(*)')
          .single();

        // Also initialize journey_stats for the founder if not present
        const { data: statsData } = await supabase.from('journey_stats').select('id').eq('user_id', targetUserId).maybeSingle();
        if (!statsData) {
          await supabase.from('journey_stats').insert({
            user_id: targetUserId,
            current_day: cohortDay,
            streak_days: cohortDay,
            completed_tasks: 7,
            total_tasks: 30,
            completion_rate: `${Math.round((7 / 30) * 100)}%`,
          });
        }

        return {
          success: true,
          message: `Founder access granted to ${founderName} (${founderEmail}). Role elevated to Founder.`,
          user_id: targetUserId,
          status: 'accepted',
          idea: updatedIdea || idea,
        };
      } catch (err) {
        console.warn('[AdminService] grantFounderAccess error:', err.message);
      }
    }

    // Mock fallback
    idea.status = 'accepted';
    return {
      success: true,
      message: `Founder access granted in mock store.`,
      idea,
    };
  },

  deleteIdea: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('idea_submissions').delete().eq('id', id);
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[AdminService] deleteIdea exception:', err.message);
      }
    }
    const idx = (mockStore.ideas || []).findIndex((i) => i.id === id);
    if (idx !== -1) mockStore.ideas.splice(idx, 1);
    return { deleted: true, id };
  },

  // ==========================================================================
  // 3. COMMUNITY POSTS MANAGEMENT
  // ==========================================================================
  getCommunityPosts: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('community_posts').select('*');

        if (filters.type && filters.type !== 'all') {
          query = query.eq('type', filters.type.toLowerCase());
        }
        if (filters.isActive !== undefined && filters.isActive !== '') {
          query = query.eq('is_active', filters.isActive === 'true' || filters.isActive === true);
        }
        if (filters.search) {
          query = query.or(`title.ilike.%${filters.search}%,content.ilike.%${filters.search}%,author_name.ilike.%${filters.search}%`);
        }
        if (filters.is_bot !== undefined && filters.is_bot !== 'all' && filters.is_bot !== '') {
          const isBotBool = filters.is_bot === true || filters.is_bot === 'true';
          query = query.eq('is_bot', isBotBool);
        }

        query = query.order('created_at', { ascending: false });

        const [postsRes, commentsRes] = await Promise.all([
          query,
          supabase.from('community_comments').select('*').order('created_at', { ascending: true })
        ]);

        if (!postsRes.error && Array.isArray(postsRes.data)) {
          const commentsByPost = {};
          (commentsRes.data || []).forEach((c) => {
            const pid = String(c.post_id);
            if (!commentsByPost[pid]) commentsByPost[pid] = [];
            commentsByPost[pid].push(c);
          });

          return postsRes.data.map((p) => {
            const pComments = commentsByPost[String(p.id)] || commentsByPost[String(p.post_id)] || [];
            return {
              ...p,
              tag: '',
              tag_color: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
              tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
              meta_notice: '',
              metaNotice: '',
              comments: pComments,
              comment_count: pComments.length,
              comments_count: pComments.length,
              like_count: p.likes || (Array.isArray(p.liked_by) ? p.liked_by.length : 0),
              is_bot: Boolean(p.is_bot ?? p.isBot ?? false),
              isBot: Boolean(p.is_bot ?? p.isBot ?? false),
            };
          });
        }
      } catch (err) {
        console.warn('[AdminService] getCommunityPosts exception:', err.message);
      }
    }

    // Mock fallback
    let posts = [...(mockStore.communityPosts || [])];
    if (filters.type && filters.type !== 'all') {
      posts = posts.filter((p) => p.type === filters.type);
    }
    if (filters.is_bot !== undefined && filters.is_bot !== 'all' && filters.is_bot !== '') {
      const isBotBool = filters.is_bot === true || filters.is_bot === 'true';
      posts = posts.filter((p) => Boolean(p.is_bot ?? p.isBot ?? false) === isBotBool);
    }
    return posts.map((p) => ({
      ...p,
      tag: '',
      tag_color: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
      tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
      meta_notice: '',
      metaNotice: '',
      comment_count: Array.isArray(p.comments) ? p.comments.length : 0,
      comments_count: Array.isArray(p.comments) ? p.comments.length : 0,
      like_count: p.likes || 0,
      is_bot: Boolean(p.is_bot ?? p.isBot ?? false),
      isBot: Boolean(p.is_bot ?? p.isBot ?? false),
    }));
  },

  getCommunityPostById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const isNumeric = !isNaN(Number(id));
        let query = supabase.from('community_posts').select('*');

        if (isNumeric) {
          query = query.eq('post_id', Number(id));
        } else {
          query = query.eq('id', id);
        }
        const [postRes, commentsRes] = await Promise.all([
          query.maybeSingle(),
          supabase.from('community_comments').select('*').order('created_at', { ascending: true })
        ]);
        if (!postRes.error && postRes.data) {
          const post = postRes.data;
          const pComments = (commentsRes.data || []).filter((c) =>
            String(c.post_id) === String(post.id) || String(c.post_id) === String(post.post_id)
          );
          return {
            ...post,
            tag: '',
            tag_color: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
            meta_notice: '',
            comments: pComments,
            comment_count: pComments.length,
            comments_count: pComments.length,
            like_count: post.likes || (Array.isArray(post.liked_by) ? post.liked_by.length : 0),
          };
        }
      } catch (err) {
        console.warn('[AdminService] getCommunityPostById exception:', err.message);
      }
    }
    return (mockStore.communityPosts || []).find((p) => String(p.id) === String(id) || String(p.post_id) === String(id)) || null;
  },

  createCommunityPost: async (postData) => {
    const numericPostId = Date.now() + Math.floor(Math.random() * 1000);
    const newRecord = {
      post_id: numericPostId,
      author_id: postData.author_id ? toUuid(postData.author_id) : null,
      author_name: postData.author_name || 'Launchpad Team',
      author_role: postData.author_role || 'Venture Operations',
      author_avatar: postData.author_avatar || 'LT',
      author_avatar_bg: postData.author_avatar_bg || 'bg-amber-100 text-amber-800',
      type: (postData.type || 'milestones').toLowerCase(),
      tag: '',
      tag_color: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
      title: postData.title,
      content: postData.content,
      meta_notice: '',
      media_url: postData.media_url || null,
      media_type: postData.media_type || null,
      media_name: postData.media_name || null,
      likes: 0,
      liked_by: [],
      is_active: postData.is_active !== undefined ? Boolean(postData.is_active) : true,
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('community_posts').insert(newRecord).select('*').single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] createCommunityPost error:', err.message);
      }
    }

    const fallback = { ...newRecord, id: generateUuid(), created_at: new Date().toISOString() };
    mockStore.communityPosts = [fallback, ...(mockStore.communityPosts || [])];
    return fallback;
  },

  updateCommunityPost: async (id, postData) => {
    const updatePayload = {
      ...postData,
      updated_at: new Date().toISOString(),
    };
    delete updatePayload.id;
    delete updatePayload.comments;

    if (isSupabaseConfigured) {
      try {
        const isNumeric = !isNaN(Number(id));
        let query = supabase.from('community_posts').update(updatePayload);
        query = isNumeric ? query.eq('post_id', Number(id)) : query.eq('id', id);
        const { data, error } = await query.select('*').single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] updateCommunityPost error:', err.message);
      }
    }

    const post = (mockStore.communityPosts || []).find((p) => String(p.id) === String(id) || String(p.post_id) === String(id));
    if (post) {
      Object.assign(post, updatePayload);
      return post;
    }
    return null;
  },

  togglePostActiveStatus: async (id, isActive) => {
    return adminService.updateCommunityPost(id, { is_active: Boolean(isActive) });
  },

  deleteCommunityPost: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const isNumeric = !isNaN(Number(id));
        let query = supabase.from('community_posts').delete();
        query = isNumeric ? query.eq('post_id', Number(id)) : query.eq('id', id);
        const { error } = await query;
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[AdminService] deleteCommunityPost error:', err.message);
      }
    }

    const idx = (mockStore.communityPosts || []).findIndex((p) => String(p.id) === String(id) || String(p.post_id) === String(id));
    if (idx !== -1) mockStore.communityPosts.splice(idx, 1);
    return { deleted: true, id };
  },

  // ==========================================================================
  // 4. USER PROFILE MANAGEMENT & WAITLIST
  // ==========================================================================
  getUsers: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('users').select('*');

        if (filters.role && filters.role !== 'all') {
          query = query.ilike('role', `%${filters.role}%`);
        }
        if (filters.track && filters.track !== 'all') {
          query = query.eq('track', filters.track);
        }
        if (filters.cohortDay) {
          query = query.eq('cohort_day', Number(filters.cohortDay));
        }
        if (filters.search) {
          query = query.or(`name.ilike.%${filters.search}%,email.ilike.%${filters.search}%,project_name.ilike.%${filters.search}%`);
        }
        if (filters.is_bot !== undefined && filters.is_bot !== 'all' && filters.is_bot !== '') {
          const isBotBool = filters.is_bot === true || filters.is_bot === 'true';
          query = query.eq('is_bot', isBotBool);
        }

        query = query.order('created_at', { ascending: false });

        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          return data.map((u) => ({
            ...u,
            is_bot: Boolean(u.is_bot ?? u.isBot ?? false),
            isBot: Boolean(u.is_bot ?? u.isBot ?? false),
          }));
        }
      } catch (err) {
        console.warn('[AdminService] getUsers exception:', err.message);
      }
    }

    let users = [...(mockStore.users || [])];
    if (filters.role && filters.role !== 'all') {
      users = users.filter((u) => (u.role || '').toLowerCase().includes(filters.role.toLowerCase()));
    }
    if (filters.is_bot !== undefined && filters.is_bot !== 'all' && filters.is_bot !== '') {
      const isBotBool = filters.is_bot === true || filters.is_bot === 'true';
      users = users.filter((u) => Boolean(u.is_bot ?? u.isBot ?? false) === isBotBool);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      users = users.filter((u) => (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q));
    }
    return users.map((u) => ({
      ...u,
      is_bot: Boolean(u.is_bot ?? u.isBot ?? false),
      isBot: Boolean(u.is_bot ?? u.isBot ?? false),
    }));
  },

  getUserById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { data: user, error } = await supabase.from('users').select('*').eq('id', id).maybeSingle();
        if (!error && user) {
          // Fetch linked user records for comprehensive admin profile
          const [ideasRes, submissionsRes, statsRes] = await Promise.all([
            supabase.from('idea_submissions').select('*').eq('user_id', id),
            supabase.from('journey_submissions').select('*, journey_subtasks(title, day)').eq('user_id', id),
            supabase.from('journey_stats').select('*').eq('user_id', id).maybeSingle(),
          ]);

          return {
            ...user,
            idea_submissions: ideasRes.data || [],
            journey_submissions: submissionsRes.data || [],
            journey_stats: statsRes.data || null,
          };
        }
      } catch (err) {
        console.warn('[AdminService] getUserById error:', err.message);
      }
    }

    const u = (mockStore.users || []).find((usr) => usr.id === id);
    return u ? { ...u, idea_submissions: [], journey_submissions: [], journey_stats: null } : null;
  },

  createUser: async (userData) => {
    const userRecord = {
      name: userData.name,
      email: userData.email,
      role: userData.role || 'Builder',
      project_name: userData.project_name || '',
      cohort_day: Number(userData.cohort_day) || 1,
      open_bandwidth_hours: Number(userData.open_bandwidth_hours) || 10,
      skills: Array.isArray(userData.skills) ? userData.skills : ['Engineering'],
      track: userData.track || 'Engineering',
      avatar: userData.avatar || (userData.name ? userData.name.slice(0, 2).toUpperCase() : 'LP'),
      avatar_bg: userData.avatar_bg || 'bg-slate-100 text-slate-800',
      headline: userData.headline || `${userData.role || 'Builder'} @ Launchpad`,
      bio: userData.bio || '',
      github: userData.github || '',
      twitter: userData.twitter || '',
      email_notifications: userData.email_notifications !== false,
      sprint_invites: userData.sprint_invites !== false,
      weekly_digest: Boolean(userData.weekly_digest),
      is_bot: Boolean(userData.is_bot ?? userData.isBot ?? false),
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('users').insert(userRecord).select('*').single();
        if (!error && data) {
          if (userRecord.is_bot) {
            try {
              await supabase.from('bot_users').upsert({
                user_id: data.id,
                name: data.name,
                email: data.email,
                bot_type: userData.bot_type || 'community_bot',
                description: userData.description || 'Admin created bot account',
              }, { onConflict: 'user_id' });
            } catch (bErr) {}
          }
          return {
            ...data,
            is_bot: Boolean(data.is_bot ?? data.isBot ?? false),
            isBot: Boolean(data.is_bot ?? data.isBot ?? false),
          };
        }
      } catch (err) {
        console.warn('[AdminService] createUser error:', err.message);
      }
    }

    const fallback = { ...userRecord, id: generateUuid(), created_at: new Date().toISOString() };
    mockStore.users = [fallback, ...(mockStore.users || [])];
    return fallback;
  },

  updateUser: async (id, userData) => {
    const updatePayload = {
      ...userData,
      updated_at: new Date().toISOString(),
    };
    delete updatePayload.id;
    delete updatePayload.idea_submissions;
    delete updatePayload.journey_submissions;
    delete updatePayload.journey_stats;

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('users')
          .update(updatePayload)
          .eq('id', id)
          .select('*')
          .single();
        if (!error && data) {
          if (updatePayload.is_bot !== undefined) {
            try {
              if (updatePayload.is_bot) {
                await supabase.from('bot_users').upsert({
                  user_id: data.id,
                  name: data.name,
                  email: data.email,
                  bot_type: 'community_bot',
                }, { onConflict: 'user_id' });
              } else {
                await supabase.from('bot_users').delete().eq('user_id', id);
              }
            } catch (bErr) {}
          }
          return {
            ...data,
            is_bot: Boolean(data.is_bot ?? data.isBot ?? false),
            isBot: Boolean(data.is_bot ?? data.isBot ?? false),
          };
        }
      } catch (err) {
        console.warn('[AdminService] updateUser error:', err.message);
      }
    }

    const user = (mockStore.users || []).find((u) => u.id === id);
    if (user) {
      Object.assign(user, updatePayload);
      return user;
    }
    return null;
  },


  toggleUserBotStatus: async (id, isBot) => {
    return adminService.updateUser(id, { is_bot: Boolean(isBot) });
  },

  deleteUser: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('users').delete().eq('id', id);
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[AdminService] deleteUser error:', err.message);
      }
    }

    const idx = (mockStore.users || []).findIndex((u) => u.id === id);
    if (idx !== -1) mockStore.users.splice(idx, 1);
    return { deleted: true, id };
  },

  // Waitlist Subscribers
  getWaitlist: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('waitlist_subscribers').select('*');
        if (filters.status && filters.status !== 'all') {
          query = query.eq('status', filters.status);
        }
        if (filters.search) {
          query = query.ilike('email', `%${filters.search}%`);
        }
        query = query.order('created_at', { ascending: false });
        const { data, error } = await query;
        if (!error && Array.isArray(data)) return data;
      } catch (err) {
        console.warn('[AdminService] getWaitlist error:', err.message);
      }
    }
    return mockStore.waitlist || [];
  },

  updateWaitlistStatus: async (id, status) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('waitlist_subscribers')
          .update({ status })
          .eq('id', id)
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] updateWaitlistStatus error:', err.message);
      }
    }
    return { id, status };
  },

  // ==========================================================================
  // 5. COMMENTS MODERATION
  // ==========================================================================
  getComments: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('community_comments').select('*');

        if (filters.postId) {
          query = query.eq('post_id', filters.postId);
        }
        if (filters.search) {
          query = query.or(`text.ilike.%${filters.search}%,author_name.ilike.%${filters.search}%`);
        }

        query = query.order('created_at', { ascending: false });

        const [commentsRes, postsRes] = await Promise.all([
          query,
          supabase.from('community_posts').select('id, post_id, title, type')
        ]);

        if (!commentsRes.error && Array.isArray(commentsRes.data)) {
          const postMap = {};
          (postsRes.data || []).forEach((p) => {
            postMap[String(p.id)] = p;
            if (p.post_id) postMap[String(p.post_id)] = p;
          });
          return commentsRes.data.map((c) => ({
            ...c,
            post: postMap[String(c.post_id)] || { id: c.post_id, title: 'Community Discussion', type: 'learnings' },
          }));
        }
      } catch (err) {
        console.warn('[AdminService] getComments error:', err.message);
      }
    }

    // Mock fallback
    let allComments = [];
    (mockStore.communityPosts || []).forEach((p) => {
      (p.comments || []).forEach((c) => {
        allComments.push({
          ...c,
          post_id: p.id,
          post: { id: p.id, title: p.title, type: p.type },
        });
      });
    });
    return allComments;
  },

  createComment: async (postId, { text, authorName, authorId }) => {
    const newComment = {
      post_id: postId,
      author_id: authorId ? toUuid(authorId) : null,
      author_name: authorName || 'Launchpad Team',
      text: text.trim(),
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('community_comments')
          .insert(newComment)
          .select('*, author:users(name, avatar, role)')
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] createComment error:', err.message);
      }
    }

    return { ...newComment, id: generateUuid(), created_at: new Date().toISOString() };
  },

  deleteComment: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('community_comments').delete().eq('id', id);
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[AdminService] deleteComment error:', err.message);
      }
    }
    return { deleted: true, id };
  },

  // ==========================================================================
  // 6. GUIDANCE MANAGEMENT (AI & MENTOR SESSIONS)
  // ==========================================================================
  getGuidanceSessions: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('journey_guidance_sessions').select('*');

        if (filters.userId) {
          query = query.eq('user_id', filters.userId);
        }
        if (filters.sprintDay) {
          query = query.eq('sprint_day', Number(filters.sprintDay));
        }
        if (filters.topic && filters.topic !== 'all') {
          query = query.eq('topic', filters.topic);
        }

        query = query.order('updated_at', { ascending: false });

        const [sessionsRes, messagesRes, usersRes] = await Promise.all([
          query,
          supabase.from('journey_guidance_messages').select('*').order('created_at', { ascending: true }),
          supabase.from('users').select('id, name, email, avatar, role, project_name')
        ]);

        if (!sessionsRes.error && Array.isArray(sessionsRes.data)) {
          const msgsBySession = {};
          (messagesRes.data || []).forEach((m) => {
            const sid = String(m.session_id);
            if (!msgsBySession[sid]) msgsBySession[sid] = [];
            msgsBySession[sid].push(m);
          });
          const userMap = {};
          (usersRes.data || []).forEach((u) => {
            userMap[String(u.id)] = u;
          });

          return sessionsRes.data.map((s) => {
            const sMsgs = msgsBySession[String(s.id)] || [];
            return {
              ...s,
              user: userMap[String(s.user_id)] || null,
              messages: sMsgs,
              message_count: sMsgs.length,
              last_message: sMsgs.length > 0 ? sMsgs[sMsgs.length - 1] : null,
            };
          });
        }
      } catch (err) {
        console.warn('[AdminService] getGuidanceSessions error:', err.message);
      }
    }

    return mockStore.guidanceSessions || [];
  },

  getGuidanceSessionById: async (sessionId) => {
    if (isSupabaseConfigured) {
      try {
        const [sessionRes, messagesRes] = await Promise.all([
          supabase.from('journey_guidance_sessions').select('*, user:users(id, name, email, avatar, role, project_name)').eq('id', sessionId).maybeSingle(),
          supabase.from('journey_guidance_messages').select('*').eq('session_id', sessionId).order('created_at', { ascending: true }),
        ]);

        if (sessionRes.data) {
          return {
            ...sessionRes.data,
            messages: messagesRes.data || [],
          };
        }
      } catch (err) {
        console.warn('[AdminService] getGuidanceSessionById error:', err.message);
      }
    }
    return null;
  },

  createGuidanceSession: async ({ userId, title, sprintDay, sprintPhase, topic }) => {
    const sessionRecord = {
      user_id: userId ? toUuid(userId) : null,
      title: title || `Sprint Day ${sprintDay || 8} Guidance Session`,
      sprint_day: Number(sprintDay) || 8,
      sprint_phase: sprintPhase || 'Phase 2: MVP Sprint & Architecture Build',
      topic: topic || 'architecture',
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('journey_guidance_sessions').insert(sessionRecord).select('*').single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] createGuidanceSession error:', err.message);
      }
    }

    return { ...sessionRecord, id: generateUuid(), created_at: new Date().toISOString() };
  },

  sendGuidanceMessage: async (sessionId, { role = 'assistant', content, userId, metadata = {} }) => {
    const messageRecord = {
      session_id: sessionId,
      user_id: userId ? toUuid(userId) : null,
      role: ['user', 'assistant', 'system'].includes(role) ? role : 'assistant',
      content,
      metadata: { ...metadata, is_admin_reply: true, sent_at: new Date().toISOString() },
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('journey_guidance_messages').insert(messageRecord).select('*').single();
        if (!error && data) {
          // Update session updated_at
          await supabase.from('journey_guidance_sessions').update({ updated_at: new Date().toISOString() }).eq('id', sessionId);
          return data;
        }
      } catch (err) {
        console.warn('[AdminService] sendGuidanceMessage error:', err.message);
      }
    }

    return { ...messageRecord, id: generateUuid(), created_at: new Date().toISOString() };
  },

  deleteGuidanceSession: async (sessionId) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('journey_guidance_sessions').delete().eq('id', sessionId);
        if (!error) return { deleted: true, id: sessionId };
      } catch (err) {
        console.warn('[AdminService] deleteGuidanceSession error:', err.message);
      }
    }
    return { deleted: true, id: sessionId };
  },

  getGuidanceTemplates: () => {
    return [
      {
        id: 'tmpl-1',
        phase: 'Phase 1: Ideation & Problem Validation (Days 1–7)',
        templates: [
          { title: 'ICP Formulation & 10 User Interviews', prompt: 'How do I conduct 10 customer discovery interviews for my ICP without sounding like a salesperson?' },
          { title: 'Unit Economics & CAC/LTV Model', prompt: 'Help me draft an early unit economics model for a B2B SaaS tool charging ₹2,500/mo.' },
        ],
      },
      {
        id: 'tmpl-2',
        phase: 'Phase 2: MVP Sprint & Architecture Build (Days 8–14)',
        templates: [
          { title: 'Relational Database & Auth Pipeline', prompt: 'Review our PostgreSQL schema design for multi-tenant workspace isolation.' },
          { title: 'WebSocket Streaming & Latency Optimization', prompt: 'How to architect real-time event streaming while keeping compute under free-tier limits?' },
        ],
      },
      {
        id: 'tmpl-3',
        phase: 'Phase 3: Alpha Testing & Friction Logging (Days 15–21)',
        templates: [
          { title: '15 Alpha Tester Onboarding Runbook', prompt: 'What questions should I ask during a 20-minute screen-share usability walkthrough?' },
          { title: 'Retention Funnels & Drop-off Fixes', prompt: 'How do I diagnose high drop-off between step 2 and step 3 in our onboarding flow?' },
        ],
      },
      {
        id: 'tmpl-4',
        phase: 'Phase 4: Launch, Growth & Demo Day (Days 22–30)',
        templates: [
          { title: 'Demo Day 3-Minute Venture Pitch', prompt: 'Structure a compelling 3-minute Demo Day presentation for angel investors and venture mentors.' },
          { title: 'Product Hunt Launch & Waitlist Blast', prompt: 'Provide a day-by-day launch checklist for Product Hunt and Twitter teaser campaign.' },
        ],
      },
    ];
  },

  // ==========================================================================
  // 7. MENTORING (1:1 SESSIONS & CONVERSATIONS)
  // ==========================================================================
  getMentoringConversations: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('conversations').select('*');

        if (filters.isActive !== undefined && filters.isActive !== '') {
          query = query.eq('is_active', filters.isActive === 'true' || filters.isActive === true);
        }
        if (filters.search) {
          query = query.or(`context_anchor.ilike.%${filters.search}%,subtitle.ilike.%${filters.search}%,last_message.ilike.%${filters.search}%`);
        }

        query = query.order('last_message_at', { ascending: false });

        const [convsRes, msgsRes] = await Promise.all([
          query,
          supabase.from('messages').select('*').order('created_at', { ascending: true })
        ]);

        if (!convsRes.error && Array.isArray(convsRes.data)) {
          const msgsByConv = {};
          (msgsRes.data || []).forEach((m) => {
            const cid = String(m.conversation_id);
            if (!msgsByConv[cid]) msgsByConv[cid] = [];
            msgsByConv[cid].push(m);
          });

          return convsRes.data.map((conv) => {
            const cMsgs = msgsByConv[String(conv.id)] || [];
            return {
              ...conv,
              messages: cMsgs,
              message_count: cMsgs.length,
              unread_count: cMsgs.filter((m) => !m.read).length,
            };
          });
        }
      } catch (err) {
        console.warn('[AdminService] getMentoringConversations error:', err.message);
      }
    }

    return mockStore.conversations || [];
  },

  getMentoringMessages: async (conversationId) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: true });
        if (!error && Array.isArray(data)) return data;
      } catch (err) {
        console.warn('[AdminService] getMentoringMessages error:', err.message);
      }
    }
    const conv = (mockStore.conversations || []).find((c) => c.id === conversationId);
    return conv ? conv.messages || [] : [];
  },

  createMentoringSession: async ({ mentorId, menteeId, contextAnchor, subtitle, escrowRoom, initialMessage, adminName }) => {
    const convRecord = {
      context_anchor: contextAnchor || '1:1 Mentorship Session',
      subtitle: subtitle || 'Sprint Review & Technical Guidance',
      escrow_room: escrowRoom || 'Escrow Verified — Room 1:1',
      last_message: initialMessage || 'Mentorship session initialized.',
      last_message_at: new Date().toISOString(),
      is_active: true,
    };

    if (isSupabaseConfigured) {
      try {
        const { data: conv, error: convErr } = await supabase.from('conversations').insert(convRecord).select('*').single();
        if (!convErr && conv) {
          // Link participants
          const participants = [];
          if (mentorId) participants.push({ conversation_id: conv.id, user_id: toUuid(mentorId) });
          if (menteeId) participants.push({ conversation_id: conv.id, user_id: toUuid(menteeId) });

          if (participants.length > 0) {
            await supabase.from('conversation_participants').insert(participants);
          }

          // Initial message
          if (initialMessage) {
            await supabase.from('messages').insert({
              conversation_id: conv.id,
              sender_id: mentorId ? toUuid(mentorId) : null,
              sender_name: adminName || 'Venture Mentor',
              text: initialMessage,
              read: true,
            });
          }

          return conv;
        }
      } catch (err) {
        console.warn('[AdminService] createMentoringSession error:', err.message);
      }
    }

    const fallback = { ...convRecord, id: generateUuid(), created_at: new Date().toISOString() };
    return fallback;
  },

  sendMentoringMessage: async (conversationId, { senderId, senderName, text }) => {
    const msgRecord = {
      conversation_id: conversationId,
      sender_id: senderId ? toUuid(senderId) : null,
      sender_name: senderName || 'Mentor',
      text: text.trim(),
      read: true,
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('messages').insert(msgRecord).select('*').single();
        if (!error && data) {
          await supabase.from('conversations').update({
            last_message: text.trim(),
            last_message_at: new Date().toISOString(),
          }).eq('id', conversationId);
          return data;
        }
      } catch (err) {
        console.warn('[AdminService] sendMentoringMessage error:', err.message);
      }
    }

    return { ...msgRecord, id: generateUuid(), created_at: new Date().toISOString() };
  },

  updateMentoringSession: async (conversationId, updateData) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('conversations')
          .update(updateData)
          .eq('id', conversationId)
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] updateMentoringSession error:', err.message);
      }
    }
    return { id: conversationId, ...updateData };
  },

  deleteMentoringSession: async (conversationId) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('conversations').delete().eq('id', conversationId);
        if (!error) return { deleted: true, id: conversationId };
      } catch (err) {
        console.warn('[AdminService] deleteMentoringSession error:', err.message);
      }
    }
    return { deleted: true, id: conversationId };
  },

  // ==========================================================================
  // 8. JOURNEY MANAGEMENT & TASK BREAKDOWN
  // ==========================================================================
  // Core 4 Sprint Tasks (journey_tasks)
  getJourneyTasks: async () => {
    if (isSupabaseConfigured) {
      try {
        const [tasksRes, subtasksRes] = await Promise.all([
          supabase.from('journey_tasks').select('*').order('sort_order', { ascending: true }),
          supabase.from('journey_subtasks').select('*').order('sort_order', { ascending: true })
        ]);

        if (!tasksRes.error && Array.isArray(tasksRes.data)) {
          const subtasksByTask = {};
          (subtasksRes.data || []).forEach((st) => {
            const tid = String(st.task_id);
            if (!subtasksByTask[tid]) subtasksByTask[tid] = [];
            subtasksByTask[tid].push(st);
          });

          return tasksRes.data.map((t) => {
            const tSubs = subtasksByTask[String(t.id)] || [];
            return {
              ...t,
              subtasks: tSubs,
              subtask_count: tSubs.length,
            };
          });
        }
      } catch (err) {
        console.warn('[AdminService] getJourneyTasks error:', err.message);
      }
    }

    return mockStore.journeyTasks || [];
  },

  getJourneyTaskById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const [taskRes, subtasksRes] = await Promise.all([
          supabase.from('journey_tasks').select('*').eq('id', Number(id)).maybeSingle(),
          supabase.from('journey_subtasks').select('*').eq('task_id', Number(id)).order('sort_order', { ascending: true })
        ]);

        if (!taskRes.error && taskRes.data) {
          return {
            ...taskRes.data,
            subtasks: subtasksRes.data || [],
            subtask_count: (subtasksRes.data || []).length,
          };
        }
      } catch (err) {
        console.warn('[AdminService] getJourneyTaskById error:', err.message);
      }
    }
    return null;
  },

  createJourneyTask: async (taskData) => {
    const taskRecord = {
      id: Number(taskData.id) || Date.now(),
      task_number: taskData.task_number || `Task ${Date.now().toString().slice(-2)}`,
      title: taskData.title,
      days_range: taskData.days_range || 'Days 1–7',
      status: taskData.status || 'upcoming',
      summary: taskData.summary || '',
      completed_count: Number(taskData.completed_count) || 0,
      total_count: Number(taskData.total_count) || 7,
      sort_order: Number(taskData.sort_order) || 1,
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('journey_tasks').insert(taskRecord).select('*').single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] createJourneyTask error:', err.message);
      }
    }

    return taskRecord;
  },

  updateJourneyTask: async (id, taskData) => {
    const updatePayload = { ...taskData };
    delete updatePayload.id;
    delete updatePayload.subtasks;

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_tasks')
          .update(updatePayload)
          .eq('id', Number(id))
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] updateJourneyTask error:', err.message);
      }
    }
    return { id, ...updatePayload };
  },

  deleteJourneyTask: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('journey_tasks').delete().eq('id', Number(id));
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[AdminService] deleteJourneyTask error:', err.message);
      }
    }
    return { deleted: true, id };
  },

  // Daily Subtasks / Missions Breakdown (journey_subtasks)
  getJourneySubtasks: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('journey_subtasks')
          .select('*, parent_task:journey_tasks(id, task_number, title, days_range)');

        if (filters.taskId) {
          query = query.eq('task_id', Number(filters.taskId));
        }
        if (filters.day) {
          query = query.eq('day', Number(filters.day));
        }
        if (filters.status && filters.status !== 'all') {
          query = query.eq('status', filters.status);
        }

        query = query.order('sort_order', { ascending: true }).order('day', { ascending: true });

        const { data, error } = await query;
        if (!error && Array.isArray(data)) return data;
      } catch (err) {
        console.warn('[AdminService] getJourneySubtasks error:', err.message);
      }
    }

    return mockStore.journeySubtasks || [];
  },

  getJourneySubtaskById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_subtasks')
          .select('*, parent_task:journey_tasks(*)')
          .eq('id', id)
          .maybeSingle();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] getJourneySubtaskById error:', err.message);
      }
    }
    return null;
  },

  createJourneySubtask: async (subtaskData) => {
    const subtaskRecord = {
      id: subtaskData.id || `${subtaskData.task_id || 1}.${subtaskData.day || 1}`,
      task_id: Number(subtaskData.task_id) || 1,
      day: Number(subtaskData.day) || 1,
      title: subtaskData.title,
      scheduled_date: subtaskData.scheduled_date || new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      status: subtaskData.status || 'upcoming',
      question: subtaskData.question,
      sort_order: Number(subtaskData.sort_order) || Number(subtaskData.day) || 1,
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('journey_subtasks').insert(subtaskRecord).select('*').single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] createJourneySubtask error:', err.message);
      }
    }

    return subtaskRecord;
  },

  updateJourneySubtask: async (id, subtaskData) => {
    const updatePayload = { ...subtaskData };
    delete updatePayload.id;
    delete updatePayload.parent_task;

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_subtasks')
          .update(updatePayload)
          .eq('id', id)
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] updateJourneySubtask error:', err.message);
      }
    }

    return { id, ...updatePayload };
  },

  deleteJourneySubtask: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('journey_subtasks').delete().eq('id', id);
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[AdminService] deleteJourneySubtask error:', err.message);
      }
    }
    return { deleted: true, id };
  },

  // Proof of Work Submissions Review (journey_submissions)
  getJourneySubmissions: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('journey_submissions')
          .select('*, user:users(id, name, email, avatar, role, project_name), subtask:journey_subtasks(id, title, day, question)');

        if (filters.day) {
          query = query.eq('day', Number(filters.day));
        }
        if (filters.subtaskId) {
          query = query.eq('subtask_id', filters.subtaskId);
        }
        if (filters.userId) {
          query = query.eq('user_id', filters.userId);
        }
        if (filters.status && filters.status !== 'all') {
          query = query.eq('status', filters.status);
        }

        query = query.order('created_at', { ascending: false });

        const { data, error } = await query;
        if (!error && Array.isArray(data)) return data;
      } catch (err) {
        console.warn('[AdminService] getJourneySubmissions error:', err.message);
      }
    }

    return mockStore.journeySubmissions || [];
  },

  getJourneySubmissionById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_submissions')
          .select('*, user:users(*), subtask:journey_subtasks(*)')
          .eq('id', id)
          .maybeSingle();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] getJourneySubmissionById error:', err.message);
      }
    }
    return null;
  },

  evaluateJourneySubmission: async (id, { status = 'completed', verified_by, blocker_note }) => {
    const updateData = {
      status,
      verified_by: verified_by || 'Verified by Venture Admin',
      updated_at: new Date().toISOString(),
    };
    if (blocker_note !== undefined) updateData.blocker_note = blocker_note;

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_submissions')
          .update(updateData)
          .eq('id', id)
          .select('*, user:users(id, name, email), subtask:journey_subtasks(title, day)')
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[AdminService] evaluateJourneySubmission error:', err.message);
      }
    }

    return { id, ...updateData };
  },

  deleteJourneySubmission: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('journey_submissions').delete().eq('id', id);
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[AdminService] deleteJourneySubmission error:', err.message);
      }
    }
    return { deleted: true, id };
  },

  // Cohort Stats (journey_stats)
  getJourneyStatsList: async () => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_stats')
          .select('*, user:users(id, name, email, avatar, role, project_name)')
          .order('streak_days', { ascending: false });
        if (!error && Array.isArray(data)) return data;
      } catch (err) {
        console.warn('[AdminService] getJourneyStatsList error:', err.message);
      }
    }
    return [];
  },

  updateJourneyStats: async (userId, data) => {
    const updateData = {
      ...data,
      updated_at: new Date().toISOString(),
    };
    if (isSupabaseConfigured) {
      try {
        const { data: updated, error } = await supabase
          .from('journey_stats')
          .update(updateData)
          .eq('user_id', userId)
          .select('*')
          .single();
        if (!error && updated) return updated;
      } catch (err) {
        console.warn('[AdminService] updateJourneyStats error:', err.message);
      }
    }
    return { user_id: userId, ...updateData };
  },

  // ==========================================================================
  // 9. AGGREGATED ADMIN DASHBOARD OVERVIEW
  // ==========================================================================
  getDashboardOverview: async () => {
    if (isSupabaseConfigured) {
      try {
        const [
          usersRes,
          oppsRes,
          appsRes,
          ideasRes,
          postsRes,
          commentsRes,
          guidanceRes,
          mentoringRes,
          submissionsRes,
          waitlistRes,
        ] = await Promise.all([
          supabase.from('users').select('id, role, is_bot', { count: 'exact' }),
          supabase.from('opportunities').select('id, is_active, category', { count: 'exact' }),
          supabase.from('applicants').select('id, status', { count: 'exact' }),
          supabase.from('idea_submissions').select('id, status', { count: 'exact' }),
          supabase.from('community_posts').select('id, type, is_active, is_bot', { count: 'exact' }),
          supabase.from('community_comments').select('id, is_bot', { count: 'exact' }),
          supabase.from('journey_guidance_sessions').select('id', { count: 'exact' }),
          supabase.from('conversations').select('id, is_active', { count: 'exact' }),
          supabase.from('journey_submissions').select('id, status', { count: 'exact' }),
          supabase.from('waitlist_subscribers').select('id, status', { count: 'exact' }),
        ]);

                const users = usersRes.data || [];
        const opps = oppsRes.data || [];
        const apps = appsRes.data || [];
        const ideas = ideasRes.data || [];
        const posts = postsRes.data || [];
        const comments = commentsRes.data || [];
        const submissions = submissionsRes.data || [];

        const realUsersCount = users.filter((u) => !u.is_bot).length;
        const botUsersCount = users.filter((u) => Boolean(u.is_bot)).length;
        const realPostsCount = posts.filter((p) => !p.is_bot).length;
        const botPostsCount = posts.filter((p) => Boolean(p.is_bot)).length;
        const realCommentsCount = comments.filter((c) => !c.is_bot).length;
        const botCommentsCount = comments.filter((c) => Boolean(c.is_bot)).length;

        return {
          users: {
            total: usersRes.count ?? users.length,
            real_users: realUsersCount,
            bot_users: botUsersCount,
            founders: users.filter((u) => (u.role || '').toLowerCase() === 'founder').length,
            builders: users.filter((u) => (u.role || '').toLowerCase() === 'builder').length,
            mentors: users.filter((u) => (u.role || '').toLowerCase() === 'mentor').length,
          },
          opportunities: {
            total: oppsRes.count ?? opps.length,
            active: opps.filter((o) => o.is_active !== false).length,
            applicants_total: appsRes.count ?? apps.length,
            shortlisted: apps.filter((a) => a.status === 'shortlisted' || a.status === 'hired').length,
          },
          ideas: {
            total: ideasRes.count ?? ideas.length,
            under_review: ideas.filter((i) => i.status === 'under-review').length,
            interviewing: ideas.filter((i) => i.status === 'interviewing').length,
            accepted: ideas.filter((i) => i.status === 'accepted').length,
            rejected: ideas.filter((i) => i.status === 'rejected').length,
          },
          community: {
            posts_total: postsRes.count ?? posts.length,
            real_posts: realPostsCount,
            bot_posts: botPostsCount,
            comments_total: commentsRes.count ?? comments.length,
            real_comments: realCommentsCount,
            bot_comments: botCommentsCount,
            active_posts: posts.filter((p) => p.is_active !== false).length,
          },
          bot_summary: {
            total_bot_users: botUsersCount,
            total_real_users: realUsersCount,
            total_bot_posts: botPostsCount,
            total_real_posts: realPostsCount,
            total_bot_comments: botCommentsCount,
            total_real_comments: realCommentsCount,
          },
          guidance: {
            sessions_total: guidanceRes.count ?? 0,
          },
          mentoring: {
            conversations_total: mentoringRes.count ?? 0,
            active: (mentoringRes.data || []).filter((c) => c.is_active !== false).length,
          },
          journey: {
            submissions_total: submissionsRes.count ?? submissions.length,
            pending_review: submissions.filter((s) => s.status !== 'completed' && s.status !== 'approved').length,
          },
          waitlist: {
            total: waitlistRes.count ?? 0,
          },
        };
      } catch (err) {
        console.warn('[AdminService] getDashboardOverview error:', err.message);
      }
    }

    const mockUsers = mockStore.users || [];
    const mockPosts = mockStore.communityPosts || [];
    const mockRealUsers = mockUsers.filter((u) => !u.is_bot).length;
    const mockBotUsers = mockUsers.filter((u) => Boolean(u.is_bot)).length;
    const mockRealPosts = mockPosts.filter((p) => !p.is_bot).length;
    const mockBotPosts = mockPosts.filter((p) => Boolean(p.is_bot)).length;

    return {
      users: {
        total: mockUsers.length,
        real_users: mockRealUsers,
        bot_users: mockBotUsers,
        founders: mockUsers.filter((u) => (u.role || '').toLowerCase() === 'founder').length,
        builders: mockUsers.filter((u) => (u.role || '').toLowerCase() === 'builder').length,
        mentors: mockUsers.filter((u) => (u.role || '').toLowerCase() === 'mentor').length,
      },
      opportunities: { total: 8, active: 8, applicants_total: 24, shortlisted: 6 },
      ideas: { total: 10, under_review: 4, interviewing: 2, accepted: 3, rejected: 1 },
      community: {
        posts_total: mockPosts.length,
        real_posts: mockRealPosts,
        bot_posts: mockBotPosts,
        comments_total: 42,
        active_posts: mockPosts.filter((p) => p.is_active !== false).length,
      },
      bot_summary: {
        total_bot_users: mockBotUsers,
        total_real_users: mockRealUsers,
        total_bot_posts: mockBotPosts,
        total_real_posts: mockRealPosts,
      },
      guidance: { sessions_total: 9 },
      mentoring: { conversations_total: 6, active: 5 },
      journey: { submissions_total: 28, pending_review: 5 },
      waitlist: { total: 15 },
    };
  },
};

