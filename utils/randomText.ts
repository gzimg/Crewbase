const pick = (texts: string[]) => texts[Math.floor(Math.random() * texts.length)];

/** A short, plain greeting for the top of the workspace home page. */
const randomText = (name: string) => {
	const hour = new Date().getHours();

	if (hour >= 4 && hour < 12) {
		return pick([`Good morning, ${name}`, `Morning, ${name}`]);
	}
	if (hour >= 12 && hour < 18) {
		return pick([`Good afternoon, ${name}`, `Afternoon, ${name}`]);
	}
	if (hour >= 18 && hour < 23) {
		return pick([`Good evening, ${name}`, `Evening, ${name}`]);
	}
	return pick([`Still up, ${name}?`, `Working late, ${name}?`, `Hi ${name}, it's late here too.`]);
};

export default randomText;
