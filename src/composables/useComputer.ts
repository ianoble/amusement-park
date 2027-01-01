import { onUnmounted, ref } from 'vue';

/** Whether this is a computer: a wide window and a mouse or trackpad. Follows the window as it's resized. */
export function useComputer() {
	const query = window.matchMedia('(width >= 64rem) and (hover: hover) and (pointer: fine)');
	const is = ref(query.matches);
	const update = () => (is.value = query.matches);
	query.addEventListener('change', update);
	onUnmounted(() => query.removeEventListener('change', update));
	return is;
}
