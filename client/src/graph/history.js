/**
 * @fileoverview Undo/redo around a reducer.
 *
 * Gestures (dragging an atom, bending an edge) send many updates. Those are
 * dispatched with `transient: true`: they change `present` without touching
 * history, and the first one remembers where the gesture started. A `commit`
 * at the end of the gesture records that starting point as one undo step;
 * `cancel` returns to it.
 */

/** Most undo steps kept. */
export const HISTORY_LIMIT = 200;

/**
 * @param {Object} present - the initial state
 * @returns {Object} history state
 */
export const initHistory = (present) => ({ past: [], present, future: [], pending: null });

const push = (past, state) => {
    const next = [...past, state];
    return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
};

/**
 * Wraps a reducer with history.
 *
 * Extra actions: undo, redo, commit, cancel. Any action may carry
 * `transient: true` (see above).
 *
 * @param {function} reducer
 *
 * @returns {function} the history reducer
 */
export const withHistory = (reducer) => (state, action) => {
    switch (action.type) {
        case "undo": {
            if (state.pending || state.past.length === 0) return state;
            const previous = state.past[state.past.length - 1];
            return { ...state, past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future] };
        }

        case "redo": {
            if (state.pending || state.future.length === 0) return state;
            const [next, ...future] = state.future;
            return { ...state, past: push(state.past, state.present), present: next, future };
        }

        case "commit": {
            if (!state.pending) return state;
            if (state.pending.state === state.present) return { ...state, pending: null };
            return { ...state, past: push(state.past, state.pending.state), future: [], pending: null };
        }

        case "cancel": {
            if (!state.pending) return state;
            return { ...state, present: state.pending.state, pending: null };
        }

        default: {
            if (action.transient) {
                const present = reducer(state.present, action);
                if (present === state.present) return state;
                return { ...state, present, pending: state.pending || { state: state.present } };
            }
            // A regular action during a gesture closes the gesture first.
            const base = state.pending
                ? (state.pending.state === state.present ? state : { ...state, past: push(state.past, state.pending.state), future: [] })
                : state;
            const present = reducer(base.present, action);
            if (present === base.present) return state.pending ? { ...base, pending: null } : state;
            return { past: push(base.past, base.present), present, future: [], pending: null };
        }
    }
};
